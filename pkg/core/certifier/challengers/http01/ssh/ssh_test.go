package ssh

import (
	"crypto/ed25519"
	"crypto/rand"
	"errors"
	"io"
	"net"
	"os"
	"testing"
	"time"

	"github.com/pkg/sftp"
	"golang.org/x/crypto/ssh"
)

func TestHTTP01SFTPRemotePaths(t *testing.T) {
	fs := sftp.InMemHandler()
	server := startSFTP(t, fs)
	for _, tt := range []struct{ root, want, volume string }{
		{`C:\wwwroot\`, "/C:/wwwroot", "/C:"},
		{"/var/www/", "/var/www", ""},
	} {
		t.Run(tt.root, func(t *testing.T) {
			provider, err := NewChallenger(&ChallengerConfig{ServerConfig: server, WebRootPath: tt.root})
			if err != nil {
				t.Fatal(err)
			}
			present := func() error { return provider.Present(t.Context(), "example.org", "token", "auth") }
			cleanup := func() error { return provider.CleanUp(t.Context(), "example.org", "token", "auth") }
			missing := func(name string) {
				t.Helper()
				if _, err := fs.FileList.Filelist(sftp.NewRequest("Stat", name)); !errors.Is(err, os.ErrNotExist) {
					t.Fatalf("expected %q to be absent, got %v", name, err)
				}
			}

			if err := cleanup(); err == nil {
				t.Fatal("expected missing file error")
			}
			missing(tt.want)
			if tt.volume != "" {
				if err := present(); err == nil {
					t.Fatal("upload to a missing volume succeeded")
				}
				missing(tt.volume)
				if err := fs.FileCmd.Filecmd(sftp.NewRequest("Mkdir", tt.volume)); err != nil {
					t.Fatal(err)
				}
			}

			if err := present(); err != nil {
				t.Fatal(err)
			}
			target := tt.want + "/.well-known/acme-challenge/token"
			req := sftp.NewRequest("Get", target)
			req.Flags = 1 // SSH_FXF_READ
			file, err := fs.FileGet.Fileread(req)
			if err != nil {
				t.Fatal(err)
			}
			buf := make([]byte, 4)
			if _, err := file.ReadAt(buf, 0); err != nil || string(buf) != "auth" {
				t.Fatalf("read %q: %q, %v", target, buf, err)
			}
			if err := cleanup(); err != nil {
				t.Fatal(err)
			}
			missing(target)
		})
	}
}

func startSFTP(t *testing.T, fs sftp.Handlers) ServerConfig {
	t.Helper()
	_, key, err := ed25519.GenerateKey(rand.Reader)
	if err != nil {
		t.Fatal(err)
	}
	signer, err := ssh.NewSignerFromKey(key)
	if err != nil {
		t.Fatal(err)
	}
	config := &ssh.ServerConfig{NoClientAuth: true}
	config.AddHostKey(signer)
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	done := make(chan struct{})
	t.Cleanup(func() {
		ln.Close()
		<-done
	})
	go func() {
		defer close(done)
		for {
			conn, err := ln.Accept()
			if err != nil {
				return
			}
			conn.SetDeadline(time.Now().Add(10 * time.Second))
			if err := serveSFTP(conn, config, fs); err != nil && !errors.Is(err, io.EOF) {
				t.Error(err)
			}
			conn.Close()
		}
	}()
	return ServerConfig{
		SshHost:     "127.0.0.1",
		SshPort:     int32(ln.Addr().(*net.TCPAddr).Port),
		SshUsername: "test",
		SshHostKey:  string(ssh.MarshalAuthorizedKey(signer.PublicKey())),
	}
}

func serveSFTP(conn net.Conn, config *ssh.ServerConfig, fs sftp.Handlers) error {
	server, chans, reqs, err := ssh.NewServerConn(conn, config)
	if err != nil {
		return err
	}
	defer server.Close()
	go ssh.DiscardRequests(reqs)
	for incoming := range chans {
		channel, requests, err := incoming.Accept()
		if err != nil {
			return err
		}
		for req := range requests {
			if req.Type == "subsystem" {
				req.Reply(true, nil)
				srv := sftp.NewRequestServer(channel, fs)
				err := srv.Serve()
				srv.Close()
				if err != nil && !errors.Is(err, io.EOF) {
					return err
				}
				break
			}
			req.Reply(false, nil)
		}
	}
	return nil
}
