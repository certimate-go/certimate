package ssh

import (
	"testing"

	"golang.org/x/crypto/ssh"
)

func TestConfigureHostKey(t *testing.T) {
	key := hostSigner(t).PublicKey()
	publicKey := string(ssh.MarshalAuthorizedKey(key))
	for _, tc := range []struct {
		name           string
		policy         HostKeyCheckPolicyType
		key            string
		invalid, check bool
	}{
		{name: "legacy default"},
		{name: "disabled", policy: HostKeyCheckPolicyTypeNone, key: publicKey},
		{name: "implicit strict", key: publicKey, check: true},
		{name: "strict", policy: HostKeyCheckPolicyTypeStrict, key: publicKey, check: true},
		{name: "missing key", policy: HostKeyCheckPolicyTypeStrict, invalid: true},
		{name: "invalid key", key: "bad", invalid: true},
		{name: "unsupported", policy: "unknown", invalid: true},
	} {
		t.Run(tc.name, func(t *testing.T) {
			config := ServerConfig{HostKeyCheckPolicy: tc.policy, HostKey: tc.key}
			client := &ssh.ClientConfig{}
			err := config.ConfigureHostKey(client)
			if (err != nil) != tc.invalid {
				t.Fatalf("unexpected policy error: %v", err)
			}
			if tc.invalid {
				return
			}
			if err := client.HostKeyCallback("host:22", nil, key); err != nil {
				t.Fatal(err)
			}
			err = client.HostKeyCallback("host:22", nil, hostSigner(t).PublicKey())
			if (err != nil) != tc.check {
				t.Fatalf("unexpected result for a different key: %v", err)
			}
		})
	}
}
