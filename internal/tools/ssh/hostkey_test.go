package ssh

import (
	"errors"
	"testing"

	"golang.org/x/crypto/ssh"
)

type hostKeyRepositoryFunc func(accessId string, jump int, address, fingerprint string) (string, error)

func (f hostKeyRepositoryFunc) LoadOrStoreHostKey(accessId string, jump int, address, fingerprint string) (string, error) {
	return f(accessId, jump, address, fingerprint)
}

func TestHostKeyCallback(t *testing.T) {
	key := hostSigner(t).PublicKey()
	pin := ssh.FingerprintSHA256(key)
	other := ssh.FingerprintSHA256(hostSigner(t).PublicKey())
	for _, tc := range []struct {
		mode, fingerprint string
		wantOK            bool
	}{
		{"", "", false},
		{"strict", "", false},
		{"strict", pin, true},
		{"", pin, true},
		{"strict", other, false},
		{"insecure", pin, false},
		{"tofu", other, false},
		{"tofu", pin, true},
		{"tofu", "", false},
	} {
		verify := HostKeyCallback(tc.mode, tc.fingerprint, nil, "access", 0)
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
	repo := hostKeyRepositoryFunc(func(accessId string, jump int, address, fingerprint string) (string, error) {
		if accessId != "access" || jump != 1 || address != "test:22" {
			t.Fatalf("unexpected host: access %q, jump %d, address %q", accessId, jump, address)
		}
		if writeErr != nil {
			return "", writeErr
		}
		if stored == "" {
			stored = fingerprint
		}
		return stored, nil
	})
	verify := HostKeyCallback("tofu", "", repo, "access", 1)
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
