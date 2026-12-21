package ssh

import (
	"fmt"
	"strings"

	"github.com/samber/lo"
	"golang.org/x/crypto/ssh"
)

type AuthMethodType string

const (
	AuthMethodTypeNone     AuthMethodType = "none"
	AuthMethodTypePassword AuthMethodType = "password"
	AuthMethodTypeKey      AuthMethodType = "key"
)

func (config *ServerConfig) configureAuth(client *ssh.ClientConfig) error {
	authMethodType := lo.
		If(string(config.AuthMethod) != "", config.AuthMethod).
		ElseIf(config.Key != "", AuthMethodTypeKey).
		ElseIf(config.Password != "", AuthMethodTypePassword).
		Else(AuthMethodTypeNone)

	switch authMethodType {
	case AuthMethodTypeNone:
		{
			if config.Username == "" {
				return fmt.Errorf("missing username")
			}
		}

	case AuthMethodTypePassword:
		{
			if config.Username == "" {
				return fmt.Errorf("missing username")
			}
			if config.Password == "" {
				return fmt.Errorf("missing password")
			}

			password := config.Password
			authMethods := make([]ssh.AuthMethod, 0)
			authMethods = append(authMethods, ssh.Password(password))
			authMethods = append(authMethods, ssh.KeyboardInteractive(func(user, instruction string, questions []string, echos []bool) ([]string, error) {
				answers := make([]string, len(questions))
				if len(answers) == 0 {
					return answers, nil
				}

				for i, question := range questions {
					question = strings.TrimSpace(strings.TrimSuffix(strings.TrimSpace(question), ":"))
					if strings.EqualFold(question, "Password") {
						answers[i] = password
						return answers, nil
					}
				}

				return nil, fmt.Errorf("unexpected keyboard interactive question '%s'", strings.Join(questions, ", "))
			}))
			client.Auth = authMethods
		}

	case AuthMethodTypeKey:
		{
			if config.Username == "" {
				return fmt.Errorf("missing username")
			}
			if config.Key == "" {
				return fmt.Errorf("missing key")
			}

			key := config.Key
			keyPassphrase := config.KeyPassphrase
			keyCertificate := config.KeyCertificate

			signers, err := createSshSigners(key, keyPassphrase, keyCertificate)
			if err != nil {
				return err
			}

			client.Auth = []ssh.AuthMethod{ssh.PublicKeys(signers...)}
		}

	default:
		return fmt.Errorf("unsupported auth method '%s'", authMethodType)
	}

	return nil
}
