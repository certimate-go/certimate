package ssh

import (
	"errors"
	"fmt"
	"net"
	"strconv"
	"strings"

	"golang.org/x/crypto/ssh"
)

type Client struct {
	conns []net.Conn
	clis  []*ssh.Client
}

func NewClient(config *Config) (*Client, error) {
	if config == nil {
		return nil, fmt.Errorf("the configuration of SSH client is nil")
	}

	conns, clis, err := createConnsAndSshClients(config)
	if err != nil {
		for i := len(clis) - 1; i >= 0; i-- {
			clis[i].Close()
		}

		for i := len(conns) - 1; i >= 0; i-- {
			conns[i].Close()
		}

		return nil, err
	}

	return &Client{conns: conns, clis: clis}, nil
}

func (c *Client) RawClient() *ssh.Client {
	if len(c.clis) == 0 {
		return nil
	}

	return c.clis[len(c.clis)-1]
}

func (c *Client) Close() error {
	errs := make([]error, 0)

	for i := len(c.clis) - 1; i >= 0; i-- {
		cli := c.clis[i]
		if err := cli.Close(); err != nil {
			errs = append(errs, err)
		}
	}

	for i := len(c.conns) - 1; i >= 0; i-- {
		conn := c.conns[i]
		if err := conn.Close(); err != nil {
			errs = append(errs, err)
		}
	}

	if len(errs) == 0 {
		return nil
	} else if len(errs) == 1 {
		return fmt.Errorf("ssh: %w", errs[0])
	} else {
		return fmt.Errorf("ssh: %w", errors.Join(errs...))
	}
}

func createConnsAndSshClients(config *Config) (conns []net.Conn, clis []*ssh.Client, err error) {
	conns = make([]net.Conn, 0)
	clis = make([]*ssh.Client, 0)

	var targetConn net.Conn
	if len(config.JumpServers) > 0 {
		var jumpCli *ssh.Client

		for i, jumpConfig := range config.JumpServers {
			var jumpConn net.Conn
			if jumpCli == nil {
				jumpConn, err = net.Dial("tcp", resolveAddr(jumpConfig.Host, jumpConfig.Port))
			} else {
				jumpConn, err = jumpCli.Dial("tcp", resolveAddr(jumpConfig.Host, jumpConfig.Port))
			}
			if err != nil {
				err = fmt.Errorf("ssh: failed to connect to jump server [%d]: %w", i+1, err)
				return
			}

			conns = append(conns, jumpConn)

			jumpCli, err = createSshClientWithConn(&jumpConfig, jumpConn)
			if err != nil {
				err = fmt.Errorf("ssh: failed to create jump server SSH client[%d]: %w", i+1, err)
				return
			}

			clis = append(clis, jumpCli)
		}

		// 通过跳板机发起 TCP 连接到目标服务器
		targetConn, err = jumpCli.Dial("tcp", resolveAddr(config.Host, config.Port))
		if err != nil {
			err = fmt.Errorf("ssh: failed to connect to target server: %w", err)
			return
		}

		conns = append(conns, targetConn)
	} else {
		// 直接发起 TCP 连接到目标服务器
		targetConn, err = net.Dial("tcp", resolveAddr(config.Host, config.Port))
		if err != nil {
			err = fmt.Errorf("ssh: failed to connect to target server: %w", err)
			return
		}

		conns = append(conns, targetConn)
	}

	// 创建 SSH 客户端
	targetCli, err := createSshClientWithConn(&config.ServerConfig, targetConn)
	if err != nil {
		return conns, clis, err
	}

	clis = append(clis, targetCli)

	return conns, clis, nil
}

func createSshClientWithConn(config *ServerConfig, conn net.Conn) (*ssh.Client, error) {
	if conn == nil {
		return nil, fmt.Errorf("nil conn")
	}

	addr := resolveAddr(config.Host, config.Port)
	clientConfig := &ssh.ClientConfig{User: config.Username}

	if err := config.configureAuth(clientConfig); err != nil {
		println(len(clientConfig.Auth))
		println("*************")
		return nil, fmt.Errorf("ssh: %s: %w", addr, err)
	}

	if err := config.configureHostKey(clientConfig); err != nil {
		return nil, fmt.Errorf("ssh: %s: %w", addr, err)
	}

	sshConn, chans, reqs, err := ssh.NewClientConn(conn, addr, clientConfig)
	if err != nil {
		return nil, err
	}

	return ssh.NewClient(sshConn, chans, reqs), nil
}

func createSshSigners(key, keyPassphrase, keyCertificate string) ([]ssh.Signer, error) {
	var signer ssh.Signer
	var err error
	if keyPassphrase != "" {
		signer, err = ssh.ParsePrivateKeyWithPassphrase([]byte(key), []byte(keyPassphrase))
	} else {
		signer, err = ssh.ParsePrivateKey([]byte(key))
	}
	if err != nil {
		return nil, err
	}

	keyCertificate = strings.TrimSpace(keyCertificate)
	if keyCertificate == "" {
		return []ssh.Signer{signer}, nil
	}

	parsed, _, _, _, err := ssh.ParseAuthorizedKey([]byte(keyCertificate))
	if err != nil {
		return nil, err
	}

	cert, ok := parsed.(*ssh.Certificate)
	if !ok {
		return nil, fmt.Errorf("key certificate is not an open-ssh certificate")
	} else if cert.CertType != ssh.UserCert {
		return nil, fmt.Errorf("key certificate is not a user certificate")
	}

	certSigner, err := ssh.NewCertSigner(cert, signer)
	if err != nil {
		return nil, err
	}

	return []ssh.Signer{certSigner, signer}, nil
}

func resolveAddr(host string, port int) string {
	if port == 0 {
		port = defaultPort
	}
	return net.JoinHostPort(host, strconv.Itoa(port))
}
