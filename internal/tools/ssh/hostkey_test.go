package ssh

import (
	"crypto/ecdsa"
	"crypto/elliptic"
	"crypto/rand"
	"strings"
	"testing"

	"golang.org/x/crypto/ssh"
)

func TestSSHHostKeyVerification(t *testing.T) {
	host := hostSigner(t)
	publicKey := strings.TrimSpace(string(ssh.MarshalAuthorizedKey(host.PublicKey())))
	other := string(ssh.MarshalAuthorizedKey(hostSigner(t).PublicKey()))
	for _, tc := range []struct {
		name, mode, key string
		wantSuccess     bool
	}{
		{"OpenSSH comment", "strict", publicKey + " root@test", true},
		{"invalid key", "strict", "invalid", false},
		{"fingerprint is not a public key", "strict", ssh.FingerprintSHA256(host.PublicKey()), false},
		{"multiple keys", "strict", publicKey + "\n" + publicKey, false},
		{"wrong key", "strict", other, false},
		{"key without mode", "", other, false},
		{"unknown mode", "unknown", publicKey, false},
		{"explicitly disabled", "none", "", true},
		{"legacy without settings", "", "", true},
		{"legacy first use", "tofu", "", true},
	} {
		t.Run(tc.name, func(t *testing.T) {
			server := serveSSH(t, host, tc.wantSuccess, nil)
			server.HostKeyVerification = tc.mode
			server.HostPublicKey = tc.key
			client, err := NewClient(&Config{ServerConfig: server})
			if err == nil {
				client.Close()
			}
			if (err == nil) != tc.wantSuccess {
				t.Fatalf("unexpected connection result: %v", err)
			}
		})
	}
}

func TestSSHNegotiatesConfiguredHostKey(t *testing.T) {
	key, err := ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
	if err != nil {
		t.Fatal(err)
	}
	ecdsaHost, err := ssh.NewSignerFromKey(key)
	if err != nil {
		t.Fatal(err)
	}
	server := serveSSH(t, hostSigner(t), true, nil, ecdsaHost)
	client, err := NewClient(&Config{ServerConfig: server})
	if err != nil {
		t.Fatal(err)
	}
	client.Close()
}
