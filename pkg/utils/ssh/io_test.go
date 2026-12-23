package ssh

import (
	"bufio"
	"bytes"
	"context"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"
	"testing"
	"time"

	"github.com/povsister/scp"
)

func TestRemoteFilePath(t *testing.T) {
	for _, tt := range []struct{ input, want string }{
		{"/www/absent/../ssl/cert.pem", "/www/ssl/cert.pem"},
		{`ssl\missing/../site\cert.pem`, "ssl/site/cert.pem"},
		{`C:\missing\..\ssl\cert.pem`, "C:/ssl/cert.pem"},
		{`\\server\share\..\ssl\cert.pem`, "//server/share/ssl/cert.pem"},
		{"../ssl/./cert.pem", "../ssl/cert.pem"},
	} {
		got, err := remoteFilePath(tt.input)
		if err != nil || got != tt.want {
			t.Errorf("remoteFilePath(%q) = %q, %v, want %q", tt.input, got, err, tt.want)
		}
	}
	for _, p := range []string{"", "/", "ssl/", "ssl/.", "ssl/sub/..", `C:\`, `\\server\share`} {
		if _, err := remoteFilePath(p); err == nil {
			t.Errorf("accepted directory %q as a file", p)
		}
	}
}

func TestSCPTarget(t *testing.T) {
	for _, tt := range []struct{ path, root, names string }{
		{"cert.pem", ".", "cert.pem"},
		{"../../live/key", "./../..", "live/key"},
		{"/etc/ssl/site.pem", "/", "etc/ssl/site.pem"},
		{"C:/ssl/key", "C:/", "ssl/key"},
		{"C:ssl/key", "C:.", "ssl/key"},
		{"//host/tls files/ssl/key", "//host/tls files/", "ssl/key"},
		{"//host/c$/ssl/key", "//host/c$/", "ssl/key"},
	} {
		cmd, names, err := scpTarget(tt.path)
		if err != nil || !strings.HasSuffix(cmd, `"`+tt.root+`"`) || strings.Join(names, "/") != tt.names {
			t.Errorf("scpTarget(%q) = %q, %q, %v", tt.path, cmd, names, err)
		}
	}
	for _, p := range []string{"dir\nname/file", "dir/key\rfile", "dir/\x00file", `//host/share"/key`, "//host/$HOME/key"} {
		if _, _, err := scpTarget(p); err == nil {
			t.Errorf("accepted invalid SCP path %q", p)
		}
	}
}

func TestSCPRejectsFailedTransfer(t *testing.T) {
	for _, reply := range []string{
		"\x01not a directory\n",
		"\x02mkdir failed\n",
		"\x00\x01open failed\n",
		"\x00\x00\x01write failed\n",
		"\x00\x00\x00", // 退出目录时连接中断
	} {
		var sent bytes.Buffer
		reader := bufio.NewReader(strings.NewReader(reply))
		if err := sendSCP(&sent, reader, []string{"ssl", "cert.pem"}, []byte("cert")); err == nil {
			t.Errorf("ignored error or lost acknowledgement in %q", reply)
		}
	}
}

// 直接驱动 OpenSSH 的接收端，验证落盘位置，不能只检查退出码。
func TestSCPReceiver(t *testing.T) {
	if runtime.GOOS == "windows" {
		t.Skip("requires a POSIX shell")
	}
	if _, err := exec.LookPath("scp"); err != nil {
		t.Skip("scp not installed")
	}
	fileMode, dirMode := scp.DefaultFilePerm, scp.DefaultDirPerm
	t.Cleanup(func() { scp.DefaultFilePerm, scp.DefaultDirPerm = fileMode, dirMode })
	scp.DefaultFilePerm, scp.DefaultDirPerm = 0o600, 0o700

	root := t.TempDir()
	send := func(target string, data []byte) error {
		t.Helper()
		path, err := remoteFilePath(target)
		if err != nil {
			return err
		}
		command, names, err := scpTarget(path)
		if err != nil {
			return err
		}
		ctx, cancel := context.WithTimeout(t.Context(), 10*time.Second)
		defer cancel()
		cmd := exec.CommandContext(ctx, "sh", "-c", command)
		cmd.Dir = root
		in, err := cmd.StdinPipe()
		if err != nil {
			t.Fatal(err)
		}
		out, err := cmd.StdoutPipe()
		if err != nil {
			t.Fatal(err)
		}
		if err := cmd.Start(); err != nil {
			t.Fatal(err)
		}
		reader := bufio.NewReader(out)
		if err = readSCPAck(reader); err == nil {
			err = sendSCP(in, reader, names, data)
		}
		in.Close()
		waitErr := cmd.Wait()
		if err != nil {
			return err
		}
		return waitErr
	}

	for _, tt := range []struct{ target, want string }{
		{"ssl/site.key", "ssl/site.key"},
		{"ssl/fullchain.pem", "ssl/fullchain.pem"},
		{`子目录/absent/../a b\O'Brien/$site.pfx`, "子目录/a b/O'Brien/$site.pfx"},
		{root + "/absolute/sub/file", "absolute/sub/file"},
	} {
		for _, data := range [][]byte{[]byte("first certificate"), {0, 1, 2}} {
			if err := send(tt.target, data); err != nil {
				t.Fatalf("send %q: %v", tt.target, err)
			}
			if got, err := os.ReadFile(filepath.Join(root, tt.want)); err != nil || !bytes.Equal(got, data) {
				t.Fatalf("read %q: %x, %v", tt.want, got, err)
			}
		}
	}
	for name, perm := range map[string]os.FileMode{"ssl": 0o700, "ssl/site.key": 0o600} {
		info, err := os.Stat(filepath.Join(root, name))
		if err != nil {
			t.Fatal(err)
		}
		if got := info.Mode().Perm(); got != perm {
			t.Errorf("mode of %q = %o, want %o", name, got, perm)
		}
	}
	if err := send("ssl/site.key/child", []byte("unexpected")); err == nil {
		t.Fatal("accepted a regular file as the parent directory")
	}
	if got, err := os.ReadFile(filepath.Join(root, "ssl/site.key")); err != nil || !bytes.Equal(got, []byte{0, 1, 2}) {
		t.Fatalf("parent file changed: %x, %v", got, err)
	}
}
