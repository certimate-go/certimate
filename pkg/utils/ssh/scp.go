package ssh

import (
	"bufio"
	"errors"
	"fmt"
	"io"
	"strings"
	"time"

	"github.com/povsister/scp"
	"golang.org/x/crypto/ssh"

	"github.com/certimate-go/certimate/pkg/utils/remotepath"
)

func writeRemoteWithSCP(sshCli *ssh.Client, path string, data []byte) error {
	command, names, err := scpTarget(path)
	if err != nil {
		return err
	}
	session, err := sshCli.NewSession()
	if err != nil {
		return err
	}
	defer session.Close()

	in, err := session.StdinPipe()
	if err != nil {
		return err
	}
	out, err := session.StdoutPipe()
	if err != nil {
		return err
	}
	reader := bufio.NewReader(out)
	// 保留原 SCP 客户端的 10 秒启动超时，避免远端未启动接收程序时一直等待。
	ready := make(chan error, 1)
	go func() {
		if err := session.Start(command); err != nil {
			ready <- err
			return
		}
		ready <- readSCPAck(reader)
	}()
	select {
	case err := <-ready:
		if err != nil {
			return fmt.Errorf("failed to start scp: %w", err)
		}
	case <-time.After(10 * time.Second):
		return errors.New("timed out starting scp")
	}

	if err := sendSCP(in, reader, names, data); err != nil {
		return fmt.Errorf("failed to upload %q via scp: %w", path, err)
	}
	if err := in.Close(); err != nil {
		return err
	}
	return session.Wait()
}

// -d 要求接收端的目标必须是目录。只把根目录传给远端命令，子目录和文件名通过 SCP 协议发送。
func scpTarget(path string) (string, []string, error) {
	if strings.ContainsAny(path, "\x00\r\n") {
		return "", nil, fmt.Errorf("invalid scp path %q", path)
	}

	volume := remotepath.VolumeName(path)
	// UNC 共享名可能包含空格或以 $ 结尾，禁止在双引号中仍会触发命令解释的字符。
	if strings.ContainsAny(strings.TrimSuffix(volume, "$"), "\"`$%!") {
		return "", nil, fmt.Errorf("invalid scp volume %q", volume)
	}
	path = path[len(volume):]
	root := volume + "."
	if strings.HasPrefix(path, "/") {
		root = volume + "/"
		path = path[1:]
	}
	// 相对路径开头的 .. 必须由接收端解析，不能当作新目录发送。
	for strings.HasPrefix(path, "../") {
		root += "/.."
		path = path[3:]
	}
	return `scp -q -r -d -t "` + root + `"`, strings.Split(path, "/"), nil
}

func readSCPAck(r *bufio.Reader) error {
	status, err := r.ReadByte()
	if err != nil {
		return err
	}
	switch status {
	case 0:
		return nil
	case 1, 2:
		msg, _ := r.ReadSlice('\n')
		return errors.New(strings.TrimSpace(string(msg)))
	default:
		return fmt.Errorf("unexpected scp response: %d", status)
	}
}

// SCP 递归模式用 D 逐级进入或创建目录，C 写入文件，E 退出目录。
// 每一步都要等待接收端确认，尤其不能在创建目录失败后继续发送文件。
func sendSCP(w io.Writer, r *bufio.Reader, names []string, data []byte) error {
	send := func(line string) error {
		if _, err := io.WriteString(w, line); err != nil {
			return err
		}
		return readSCPAck(r)
	}

	dirs, file := names[:len(names)-1], names[len(names)-1]
	for _, dir := range dirs {
		if err := send(fmt.Sprintf("D%04o 0 %s\n", scp.DefaultDirPerm.Perm(), dir)); err != nil {
			return err
		}
	}
	if err := send(fmt.Sprintf("C%04o %d %s\n", scp.DefaultFilePerm.Perm(), len(data), file)); err != nil {
		return err
	}
	if _, err := w.Write(data); err != nil {
		return err
	}
	if err := send("\x00"); err != nil {
		return err
	}
	for range dirs {
		if err := send("E\n"); err != nil {
			return err
		}
	}
	return nil
}
