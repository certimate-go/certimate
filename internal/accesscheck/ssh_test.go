package accesscheck

import (
	"context"
	"crypto/ed25519"
	"crypto/rand"
	"net"
	"strings"
	"testing"
	"time"

	"golang.org/x/crypto/ssh"

	"github.com/certimate-go/certimate/internal/domain"
	"github.com/certimate-go/certimate/internal/domain/dtos"
	sshimpl "github.com/certimate-go/certimate/pkg/core/accesschecker/providers/ssh"
)

type sshTestRepository struct {
	config map[string]any
}

func (r *sshTestRepository) GetById(context.Context, string) (*domain.Access, error) {
	return &domain.Access{Provider: string(domain.AccessProviderTypeSSH), Config: r.config}, nil
}

func TestSSHHostKeyBeforeAuthentication(t *testing.T) {
	_, privateKey, err := ed25519.GenerateKey(rand.Reader)
	if err != nil {
		t.Fatal(err)
	}
	signer, err := ssh.NewSignerFromKey(privateKey)
	if err != nil {
		t.Fatal(err)
	}
	key := string(ssh.MarshalAuthorizedKey(signer.PublicKey()))
	other, _, err := ed25519.GenerateKey(rand.Reader)
	if err != nil {
		t.Fatal(err)
	}
	otherKey, err := ssh.NewPublicKey(other)
	if err != nil {
		t.Fatal(err)
	}
	wrongKey := string(ssh.MarshalAuthorizedKey(otherKey))
	for _, tc := range []struct {
		name, mode, key        string
		stored, jump, wantAuth bool
	}{
		{name: "matching draft", mode: "strict", key: key, wantAuth: true},
		{name: "matching saved key", stored: true, key: key, wantAuth: true},
		{name: "explicit none", mode: "none", wantAuth: true},
		{name: "missing key", mode: "strict"},
		{name: "invalid key", mode: "strict", key: "invalid"},
		{name: "changed target", key: wrongKey, stored: true},
		{name: "changed jump", mode: "strict", key: wrongKey, jump: true},
		{name: "unknown policy", mode: "invalid", key: key},
	} {
		t.Run(tc.name, func(t *testing.T) {
			listener, err := net.Listen("tcp", "127.0.0.1:0")
			if err != nil {
				t.Fatal(err)
			}
			defer listener.Close()
			done := make(chan struct{})
			gotPassword := false
			go func() {
				defer close(done)
				conn, err := listener.Accept()
				if err != nil {
					return
				}
				defer conn.Close()
				conn.SetDeadline(time.Now().Add(5 * time.Second))
				server := &ssh.ServerConfig{PasswordCallback: func(ssh.ConnMetadata, []byte) (*ssh.Permissions, error) {
					gotPassword = true
					return nil, nil
				}}
				server.AddHostKey(signer)
				if client, _, _, err := ssh.NewServerConn(conn, server); err == nil {
					defer client.Close()
					client.Wait()
				}
			}()

			config := map[string]any{
				"host": "127.0.0.1", "port": listener.Addr().(*net.TCPAddr).Port,
				"username": "test", "password": "private password", "accessId": "untrusted",
				"hostKeyCheckPolicy": tc.mode, "hostKey": tc.key,
			}
			if tc.jump {
				config = map[string]any{"host": "target.invalid", "username": "test", "jumpServers": []any{config}}
			}

			repo := &sshTestRepository{config: config}
			registry := NewRegistry()
			checker := sshimpl.New()
			if err := registry.Register(&Registration{Source: SourceCore, Checker: checker}); err != nil {
				t.Fatal(err)
			}
			req := &dtos.AccessTestReq{Source: dtos.AccessTestSourceDraft, Provider: string(domain.AccessProviderTypeSSH), Config: config}
			if tc.stored {
				req = &dtos.AccessTestReq{Source: dtos.AccessTestSourceStored, AccessId: "saved"}
			}
			result, err := NewServiceWithRegistry(registry, repo).Test(t.Context(), "tester", req)
			listener.Close()
			<-done
			if err != nil {
				t.Fatal(err)
			}
			if gotPassword != tc.wantAuth {
				t.Fatalf("server got password = %t", gotPassword)
			}
			if tc.wantAuth {
				if result.Status != dtos.AccessTestStatusPassed {
					t.Fatalf("expected successful connection: %+v", result)
				}
			} else if result.Status != dtos.AccessTestStatusFailed || result.ReasonCode != string(dtos.AccessTestReasonCodeSSHHostKeyFailed) || result.Items[1].Status != dtos.AccessTestItemStatusSkipped {
				t.Fatalf("expected rejection before authentication: %+v", result)
			}
			if strings.Contains(strings.Join(result.Diagnostics, " "), "private") {
				t.Fatalf("leaked credentials or internal error: %v", result.Diagnostics)
			}
		})
	}
}
