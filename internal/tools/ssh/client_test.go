package ssh

import (
	"crypto/ed25519"
	"crypto/rand"
	"errors"
	"io"
	"net"
	"testing"
	"time"

	"golang.org/x/crypto/ssh"
)

func hostSigner(t *testing.T) ssh.Signer {
	t.Helper()
	_, key, err := ed25519.GenerateKey(rand.Reader)
	if err != nil {
		t.Fatal(err)
	}
	signer, err := ssh.NewSignerFromKey(key)
	if err != nil {
		t.Fatal(err)
	}
	return signer
}

func serveSSH(t *testing.T, host ssh.Signer, wantPassword bool, forward *ServerConfig, otherKeys ...ssh.Signer) ServerConfig {
	t.Helper()
	listener, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}

	done := make(chan struct{})
	go func() {
		defer close(done)
		conn, err := listener.Accept()
		if err != nil {
			return
		}
		defer conn.Close()
		conn.SetDeadline(time.Now().Add(5 * time.Second))

		gotPassword := false
		config := &ssh.ServerConfig{PasswordCallback: func(ssh.ConnMetadata, []byte) (*ssh.Permissions, error) {
			gotPassword = true
			return nil, nil
		}}
		config.AddHostKey(host)
		for _, key := range otherKeys {
			config.AddHostKey(key)
		}
		server, channels, requests, err := ssh.NewServerConn(conn, config)
		if gotPassword != wantPassword {
			t.Errorf("server received password = %v, want %v", gotPassword, wantPassword)
		}
		if err != nil {
			return
		}
		defer server.Close()
		go ssh.DiscardRequests(requests)
		if forward != nil {
			channel := <-channels
			if channel == nil || channel.ChannelType() != "direct-tcpip" {
				t.Error("missing forwarded connection")
				return
			}
			tunnel, reqs, err := channel.Accept()
			if err != nil {
				t.Error(err)
				return
			}
			defer tunnel.Close()
			go ssh.DiscardRequests(reqs)
			target, err := net.Dial("tcp", resolveAddr(forward.Host, forward.Port))
			if err != nil {
				t.Error(err)
				return
			}
			go io.Copy(tunnel, target)
			io.Copy(target, tunnel)
			target.Close()
		}
		var timeout net.Error
		if errors.As(server.Wait(), &timeout) && timeout.Timeout() {
			t.Error("SSH connection not closed")
		}
	}()
	t.Cleanup(func() {
		listener.Close()
		<-done
	})
	addr := listener.Addr().(*net.TCPAddr)
	return ServerConfig{
		Host:                addr.IP.String(),
		Port:                addr.Port,
		Username:            "test",
		Password:            "test",
		AuthMethod:          AuthMethodTypePassword,
		HostKeyVerification: "strict",
		HostPublicKey:       string(ssh.MarshalAuthorizedKey(host.PublicKey())),
	}
}

func TestUnverifiedHostCannotReceivePassword(t *testing.T) {
	server := serveSSH(t, hostSigner(t), false, nil)
	server.HostPublicKey = ""
	client, err := NewClient(&Config{ServerConfig: server})
	if err == nil {
		client.Close()
		t.Fatal("connected without a host key verifier")
	}
}

func TestHostKeyVerificationThroughJumpServer(t *testing.T) {
	jumpKey, targetKey := hostSigner(t), hostSigner(t)
	for _, tt := range []struct {
		name         string
		rejectJump   bool
		rejectTarget bool
	}{
		{name: "jump key changed", rejectJump: true},
		{name: "target key changed", rejectTarget: true},
		{name: "both keys match"},
	} {
		t.Run(tt.name, func(t *testing.T) {
			target := serveSSH(t, targetKey, !tt.rejectJump && !tt.rejectTarget, nil)
			jump := serveSSH(t, jumpKey, !tt.rejectJump, &target)
			if tt.rejectJump {
				jump.HostPublicKey = target.HostPublicKey
			}
			if tt.rejectTarget {
				target.HostPublicKey = jump.HostPublicKey
			}
			client, err := NewClient(&Config{ServerConfig: target, JumpServers: []ServerConfig{jump}})
			if err == nil {
				client.Close()
			}
			if (err != nil) != (tt.rejectJump || tt.rejectTarget) {
				t.Fatalf("unexpected connection result: %v", err)
			}
		})
	}
}
