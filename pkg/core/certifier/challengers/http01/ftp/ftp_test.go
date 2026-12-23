package ftp

import (
	"io"
	"net"
	"net/textproto"
	"strings"
	"testing"
	"time"
)

func TestHTTP01RemotePaths(t *testing.T) {
	for _, tt := range []struct {
		root, want string
	}{
		{`C:\wwwroot\`, `C:\wwwroot`},
		{`\\server\share\www`, `\\server\share\www`},
		{"/var/www/", "/var/www"},
		{"public/", "/home/public"},
	} {
		t.Run(tt.root, func(t *testing.T) {
			sep := "/"
			if strings.Contains(tt.root, `\`) {
				sep = `\`
			}
			site := ftpSite{
				sep:   sep,
				dirs:  map[string]bool{"/home": true, tt.want: true},
				files: make(map[string]string),
			}
			ln, err := net.ListenTCP("tcp", &net.TCPAddr{IP: net.IPv4(127, 0, 0, 1)})
			if err != nil {
				t.Fatal(err)
			}
			defer ln.Close()
			provider, err := NewChallenger(&ChallengerConfig{
				FtpHost:     "127.0.0.1",
				FtpPort:     int32(ln.Addr().(*net.TCPAddr).Port),
				WebRootPath: tt.root,
			})
			if err != nil {
				t.Fatal(err)
			}

			run := func(cleanup bool) error {
				done := make(chan struct{})
				go func() {
					defer close(done)
					site.serve(t, ln)
				}()
				defer func() { <-done }()
				if cleanup {
					return provider.CleanUp(t.Context(), "example.org", "token", "auth")
				}
				return provider.Present(t.Context(), "example.org", "token", "auth")
			}

			if err := run(true); err == nil || len(site.dirs) != 2 {
				t.Fatal("cleanup of a missing file should fail without creating directories")
			}
			target := strings.Join([]string{tt.want, ".well-known", "acme-challenge", "token"}, sep)
			checkUpload := func() {
				t.Helper()
				if err := run(false); err != nil {
					t.Fatal(err)
				}
				if site.files[target] != "auth" {
					t.Fatalf("expected upload to %q, got %v", target, site.files)
				}
				if err := run(true); err != nil || len(site.files) != 0 {
					t.Fatalf("cleanup failed: %v, remaining files: %v", err, site.files)
				}
			}
			checkUpload()
			checkUpload()

			delete(site.dirs, strings.Join([]string{tt.want, ".well-known", "acme-challenge"}, sep))
			site.deny = "acme-challenge"
			if err := run(false); err == nil || len(site.files) != 0 {
				t.Fatal("expected failure before upload when MKD is denied")
			}
			site.deny = ""
			checkUpload()
		})
	}
}

// 只允许逐级建目录，上传和删除时必须使用当前目录下的文件名。
type ftpSite struct {
	sep, deny string
	dirs      map[string]bool
	files     map[string]string
}

func (s *ftpSite) serve(t *testing.T, ln *net.TCPListener) {
	deadline := time.Now().Add(10 * time.Second)
	ln.SetDeadline(deadline)
	conn, err := ln.Accept()
	if err != nil {
		t.Error(err)
		return
	}
	defer conn.Close()
	conn.SetDeadline(deadline)
	c := textproto.NewConn(conn)
	c.PrintfLine("220 Ready")
	wd := "/home"
	for {
		line, err := c.ReadLine()
		if err != nil {
			t.Error(err)
			return
		}
		cmd, arg, _ := strings.Cut(line, " ")
		child := strings.TrimSuffix(wd, s.sep) + s.sep + arg
		switch cmd {
		case "PWD":
			c.PrintfLine(`257 "%s"`, wd)
		case "CWD":
			switch {
			case s.dirs[arg]:
				wd = arg
			case s.dirs[child]:
				wd = child
			default:
				c.PrintfLine("550 Directory missing")
				continue
			}
			c.PrintfLine("250 OK")
		case "MKD":
			if arg == s.deny || strings.ContainsAny(arg, `/\:`) {
				c.PrintfLine("550 Cannot create directory")
				continue
			}
			s.dirs[child] = true
			c.PrintfLine("257 Created")
		case "EPSV":
			c.PrintfLine("229 (|||%d|)", ln.Addr().(*net.TCPAddr).Port)
		case "STOR":
			data, err := ln.Accept()
			if err != nil {
				t.Error(err)
				return
			}
			data.SetDeadline(deadline)
			c.PrintfLine("150 Sending")
			b, err := io.ReadAll(data)
			data.Close()
			if err != nil {
				t.Error(err)
				return
			}
			s.files[child] = string(b)
			c.PrintfLine("226 Done")
		case "DELE":
			delete(s.files, child)
			c.PrintfLine("250 OK")
		case "REIN":
			if wd != "/home" {
				t.Errorf("working directory not restored: %q", wd)
			}
			c.PrintfLine("220 Ready")
		case "QUIT":
			return
		default:
			c.PrintfLine("502 Unknown command")
		}
	}
}
