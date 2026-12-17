package accesscheck

import (
	"context"
	"crypto/ed25519"
	"crypto/rand"
	"errors"
	"net"
	"strings"
	"testing"
	"time"

	"golang.org/x/crypto/ssh"

	"github.com/certimate-go/certimate/internal/domain"
	"github.com/certimate-go/certimate/internal/domain/dtos"
	xssh "github.com/certimate-go/certimate/internal/tools/ssh"
	sshimpl "github.com/certimate-go/certimate/pkg/core/accesschecker/providers/ssh"
)

type sshTestRepository struct {
	config      map[string]any
	loadOrStore func(string, int, string, string) (string, error)
}

func (r *sshTestRepository) GetById(context.Context, string) (*domain.Access, error) {
	return &domain.Access{Provider: string(domain.AccessProviderTypeSSH), Config: r.config}, nil
}

func (r *sshTestRepository) LoadOrStoreHostKey(id string, jump int, addr, fingerprint string) (string, error) {
	return r.loadOrStore(id, jump, addr, fingerprint)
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
	pin := ssh.FingerprintSHA256(signer.PublicKey())
	for _, tc := range []struct {
		name, mode, fingerprint          string
		stored, jump, wantRepo, wantAuth bool
		repoError                        error
	}{
		{name: "matching draft", mode: "strict", fingerprint: pin, wantAuth: true},
		{name: "missing pin", mode: "strict"},
		{name: "changed target", fingerprint: "other", stored: true},
		{name: "changed jump", mode: "strict", fingerprint: "other", jump: true},
		{name: "unknown verification", mode: "invalid", fingerprint: pin},
		{name: "draft cannot enroll", mode: "tofu"},
		{name: "saved first use", mode: "tofu", stored: true, wantRepo: true, wantAuth: true},
		{name: "jump persistence failed", mode: "tofu", stored: true, jump: true, wantRepo: true, repoError: errors.New("private error")},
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
				"hostKeyVerification": tc.mode, "hostKeyFingerprint": tc.fingerprint,
			}
			wantJump := 0
			if tc.jump {
				wantJump = 1
				config = map[string]any{"host": "target.invalid", "username": "test", "jumpServers": []any{config}}
			}

			called := false
			repo := &sshTestRepository{config: config, loadOrStore: func(id string, jump int, addr, fingerprint string) (string, error) {
				called = true
				if id != "saved" || jump != wantJump || addr != listener.Addr().String() || fingerprint != pin {
					t.Errorf("unexpected pin request: %s %d %s %s", id, jump, addr, fingerprint)
				}
				return fingerprint, tc.repoError
			}}
			registry := NewRegistry()
			checker := sshimpl.NewWithHostKeyRepository(func() xssh.HostKeyRepository {
				if !tc.stored {
					t.Error("draft requested access to saved host keys")
				}
				return repo
			})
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
			if gotPassword != tc.wantAuth || called != tc.wantRepo {
				t.Fatalf("server got password = %t, repository called = %t", gotPassword, called)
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
