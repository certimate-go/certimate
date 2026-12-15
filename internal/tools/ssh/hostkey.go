package ssh

import (
	"fmt"
	"net"
	"strings"

	"golang.org/x/crypto/ssh"
)

// HostKeyStore 在首次连接时原子地保存指纹。已有指纹时返回原值，不覆盖。
type HostKeyStore interface {
	LoadOrStoreHostKey(address, fingerprint string) (string, error)
}

func HostKeyCallback(mode, fingerprint string, store HostKeyStore) ssh.HostKeyCallback {
	pin := strings.TrimSpace(fingerprint)
	return func(address string, _ net.Addr, key ssh.PublicKey) error {
		actual := ssh.FingerprintSHA256(key)
		expected := pin
		switch mode {
		case "", "strict":
		case "tofu":
			if expected == "" {
				if store == nil {
					return fmt.Errorf("missing SSH host key store for %s", address)
				}
				saved, err := store.LoadOrStoreHostKey(address, actual)
				if err != nil {
					return err
				}
				expected = saved
			}
		default:
			return fmt.Errorf("unsupported SSH host key verification mode %q", mode)
		}

		if expected == "" {
			return fmt.Errorf("missing SSH host key fingerprint for %s: verify %s independently and configure it in the SSH access settings", address, actual)
		}
		if expected != actual {
			return fmt.Errorf("SSH host key changed for %s: expected %s, received %s. Verify the server identity before updating the fingerprint in the SSH access settings", address, expected, actual)
		}
		return nil
	}
}
