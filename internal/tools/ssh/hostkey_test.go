package ssh

import (
	"errors"
	"testing"

	"golang.org/x/crypto/ssh"
)

type hostKeyStoreFunc func(address, fingerprint string) (string, error)

func (f hostKeyStoreFunc) LoadOrStoreHostKey(address, fingerprint string) (string, error) {
	return f(address, fingerprint)
}

func TestHostKeyCallback(t *testing.T) {
	key := hostSigner(t).PublicKey()
	pin := ssh.FingerprintSHA256(key)
	other := ssh.FingerprintSHA256(hostSigner(t).PublicKey())
	for _, tc := range []struct {
		mode, fingerprint string
		wantOK            bool
	}{
		{"", "", false}, {"strict", "", false}, {"strict", pin, true}, {"", pin, true},
		{"strict", other, false}, {"insecure", pin, false}, {"tofu", other, false},
		{"tofu", pin, true}, {"tofu", "", false},
	} {
		verify := HostKeyCallback(tc.mode, tc.fingerprint, nil)
		if err := verify("test:22", nil, key); (err == nil) != tc.wantOK {
			t.Errorf("mode %q fingerprint %q: %v", tc.mode, tc.fingerprint, err)
		}
	}
}

func TestFirstUseChecksStoredKey(t *testing.T) {
	key := hostSigner(t).PublicKey()
	other := hostSigner(t).PublicKey()
	writeErr := errors.New("cannot persist host key")
	var stored string
	verify := HostKeyCallback("tofu", "", hostKeyStoreFunc(func(address, fingerprint string) (string, error) {
		if address != "test:22" {
			t.Fatalf("unexpected address %s", address)
		}
		if writeErr != nil {
			return "", writeErr
		}
		if stored == "" {
			stored = fingerprint
		}
		return stored, nil
	}))
	if err := verify("test:22", nil, key); !errors.Is(err, writeErr) {
		t.Fatalf("expected storage error, got %v", err)
	}
	writeErr = nil
	if err := verify("test:22", nil, key); err != nil {
		t.Fatal(err)
	}
	if stored != ssh.FingerprintSHA256(key) {
		t.Fatal("wrong fingerprint stored")
	}
	if err := verify("test:22", nil, other); err == nil {
		t.Fatal("accepted a different key after first use")
	}
}
