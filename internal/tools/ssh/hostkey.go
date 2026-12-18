package ssh

import (
	"fmt"
	"strings"

	"golang.org/x/crypto/ssh"
)

func (config *ServerConfig) configureHostKey(client *ssh.ClientConfig) error {
	switch config.HostKeyVerification {
	case "none":
		client.HostKeyCallback = ssh.InsecureIgnoreHostKey()
		return nil
	case "strict", "", "tofu":
	default:
		return fmt.Errorf("unsupported host key verification mode %q", config.HostKeyVerification)
	}

	if config.HostPublicKey == "" {
		if config.HostKeyVerification == "strict" {
			return fmt.Errorf("missing SSH host public key")
		}
		client.HostKeyCallback = ssh.InsecureIgnoreHostKey()
		return nil
	}

	raw := strings.TrimSpace(config.HostPublicKey)
	key, _, options, _, err := ssh.ParseAuthorizedKey([]byte(raw))
	if err != nil || len(options) > 0 || strings.ContainsAny(raw, "\r\n") {
		return fmt.Errorf("invalid SSH host public key: expected one OpenSSH public key")
	}

	client.HostKeyCallback = ssh.FixedHostKey(key)
	client.HostKeyAlgorithms = []string{key.Type()}
	if key.Type() == ssh.KeyAlgoRSA {
		client.HostKeyAlgorithms = []string{ssh.KeyAlgoRSASHA256, ssh.KeyAlgoRSASHA512, ssh.KeyAlgoRSA}
	}
	return nil
}
