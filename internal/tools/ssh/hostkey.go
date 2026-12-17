package ssh

import (
	"fmt"
	"net"
	"strings"

	"golang.org/x/crypto/ssh"
)

// HostKeyRepository 在首次连接时原子地保存指纹。已有指纹时返回原值，不覆盖。
type HostKeyRepository interface {
	LoadOrStoreHostKey(accessId string, jump int, address, fingerprint string) (string, error)
}

func HostKeyCallback(mode, fingerprint string, repo HostKeyRepository, accessId string, jump int) ssh.HostKeyCallback {
	pin := strings.TrimSpace(fingerprint)
	return func(address string, _ net.Addr, key ssh.PublicKey) error {
		actual := ssh.FingerprintSHA256(key)
		expected := pin
		switch mode {
		case "", "strict":
		case "tofu":
			if expected == "" {
				if repo == nil {
					return fmt.Errorf("missing SSH host key repository for %s", address)
				}
				saved, err := repo.LoadOrStoreHostKey(accessId, jump, address, actual)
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
