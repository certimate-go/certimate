package ssh

import (
	"fmt"
	"strings"

	"github.com/samber/lo"
	"golang.org/x/crypto/ssh"
)

type HostKeyCheckPolicyType string

const (
	HostKeyCheckPolicyTypeNone   HostKeyCheckPolicyType = "none"
	HostKeyCheckPolicyTypeStrict HostKeyCheckPolicyType = "strict"
	HostKeyCheckPolicyTypeTOFU   HostKeyCheckPolicyType = "tofu"
)

// ConfigureHostKey applies the same host key policy to connections and access checks.
func (config *ServerConfig) ConfigureHostKey(client *ssh.ClientConfig) error {
	hostKeyCheckPolicyType := lo.
		If(string(config.HostKeyCheckPolicy) != "", config.HostKeyCheckPolicy).
		ElseIf(config.HostKey != "", HostKeyCheckPolicyTypeStrict).
		Else(HostKeyCheckPolicyTypeNone)

	switch hostKeyCheckPolicyType {
	case HostKeyCheckPolicyTypeNone:
		{
			client.HostKeyCallback = ssh.InsecureIgnoreHostKey()
			return nil
		}

	case HostKeyCheckPolicyTypeStrict:
		{
			if config.HostKey == "" {
				return fmt.Errorf("missing host key")
			}
		}

	// case HostKeyCheckPolicyTypeTOFU:

	default:
		return fmt.Errorf("unsupported host key check policy: '%q'", config.HostKeyCheckPolicy)
	}

	raw := strings.TrimSpace(config.HostKey)
	key, _, options, _, err := ssh.ParseAuthorizedKey([]byte(raw))
	if err != nil {
		return fmt.Errorf("invalid host key: %w", err)
	} else if len(options) > 0 {
		return fmt.Errorf("invalid host key: accept only one")
	}

	client.HostKeyCallback = ssh.FixedHostKey(key)
	client.HostKeyAlgorithms = []string{key.Type()}
	if key.Type() == ssh.KeyAlgoRSA {
		client.HostKeyAlgorithms = []string{ssh.KeyAlgoRSASHA256, ssh.KeyAlgoRSASHA512, ssh.KeyAlgoRSA}
	}
	return nil
}
