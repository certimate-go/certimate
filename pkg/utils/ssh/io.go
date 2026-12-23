package ssh

import (
	"errors"
	"fmt"
	"os"

	"github.com/pkg/sftp"
	"golang.org/x/crypto/ssh"

	"github.com/certimate-go/certimate/pkg/utils/remotepath"
)

// 将数据写入指定远程路径的文件。
// 如果目录不存在，将会递归创建目录。
// 如果文件不存在，将会创建该文件；如果文件已存在，将会覆盖原有内容。
//
// 入参:
//   - sshCli: SSH 客户端。
//   - path: 文件远程路径。
//   - data: 文件数据字节数组。
//   - useSCP: 是否使用 SCP 进行传输，否则使用 SFTP。
//
// 出参:
//   - 错误。
func WriteRemote(sshCli *ssh.Client, path string, data []byte, useSCP bool) error {
	path, err := remoteFilePath(path)
	if err != nil {
		return err
	}
	if useSCP {
		return writeRemoteWithSCP(sshCli, path, data)
	}

	return writeRemoteWithSFTP(sshCli, path, data)
}

// 与 [WriteRemote] 类似，但写入的是字符串内容。
//
// 入参:
//   - sshCli: SSH 客户端。
//   - path: 文件远程路径。
//   - content: 文件内容。
//   - useSCP: 是否使用 SCP 进行传输，否则使用 SFTP。
//
// 出参:
//   - 错误。
func WriteRemoteString(sshCli *ssh.Client, path string, content string, useSCP bool) error {
	return WriteRemote(sshCli, path, []byte(content), useSCP)
}

// 删除指定远程路径的文件。
//
// 入参:
//   - sshCli: SSH 客户端。
//   - path: 文件远程路径。
//   - useSCP: 是否使用 SCP 进行传输，否则使用 SFTP。
//
// 出参:
//   - 错误。
func RemoveRemote(sshCli *ssh.Client, path string, useSCP bool) error {
	if useSCP {
		return errors.ErrUnsupported
	}

	path, err := remoteFilePath(path)
	if err != nil {
		return err
	}
	return removeRemoteWithSFTP(sshCli, path)
}

// 清理前先检查文件名，避免将以分隔符、. 或 .. 结尾的目录误作文件。
func remoteFilePath(path string) (string, error) {
	_, name := remotepath.Split(path)
	if name == "" || name == "." || name == ".." {
		return "", fmt.Errorf("missing file name in %q", path)
	}
	return remotepath.ToSlash(remotepath.Clean(path)), nil
}

func writeRemoteWithSFTP(sshCli *ssh.Client, path string, data []byte) error {
	sftpCli, err := sftp.NewClient(sshCli)
	if err != nil {
		return fmt.Errorf("failed to create sftp client: %w", err)
	}
	defer sftpCli.Close()

	if err := ensureSFTPDir(sftpCli, remotepath.Dir(path)); err != nil {
		return fmt.Errorf("failed to create remote directory: %w", err)
	}

	file, err := sftpCli.OpenFile(path, os.O_WRONLY|os.O_CREATE|os.O_TRUNC)
	if err != nil {
		return fmt.Errorf("failed to open remote file: %w", err)
	}
	defer file.Close()

	_, err = file.Write(data)
	if err != nil {
		return fmt.Errorf("failed to write to remote file: %w", err)
	}

	return nil
}

// SFTP 的 MkdirAll 不识别盘符和 UNC 共享名，可能把卷本身创建成普通目录。
// 对这类路径只创建卷内缺失的目录，并保留服务端对卷根的解释。
func ensureSFTPDir(client *sftp.Client, dir string) error {
	if remotepath.VolumeName(dir) == "" {
		return client.MkdirAll(dir)
	}

	var missing []string
	for {
		info, err := client.Stat(dir)
		if err == nil {
			if !info.IsDir() {
				return fmt.Errorf("%q is not a directory", dir)
			}
			break
		}
		parent := remotepath.Dir(dir)
		if parent == dir || !errors.Is(err, os.ErrNotExist) {
			return fmt.Errorf("stat %q: %w", dir, err)
		}
		missing = append(missing, dir)
		dir = parent
	}

	for i := len(missing) - 1; i >= 0; i-- {
		if err := client.Mkdir(missing[i]); err != nil {
			if info, statErr := client.Stat(missing[i]); statErr != nil || !info.IsDir() {
				return err
			}
		}
	}
	return nil
}

func removeRemoteWithSFTP(sshCli *ssh.Client, path string) error {
	sftpCli, err := sftp.NewClient(sshCli)
	if err != nil {
		return fmt.Errorf("failed to create sftp client: %w", err)
	}
	defer sftpCli.Close()

	if err := sftpCli.Remove(path); err != nil {
		return fmt.Errorf("failed to remove remote file: %w", err)
	}

	return nil
}
