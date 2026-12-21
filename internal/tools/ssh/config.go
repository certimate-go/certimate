package ssh

const (
	defaultPort               int                    = 22
	defaultAuthMethod         AuthMethodType         = AuthMethodTypeNone
	defaultUsername           string                 = "root"
	defaultHostKeyCheckPolicy HostKeyCheckPolicyType = HostKeyCheckPolicyTypeNone
)

type ServerConfig struct {
	Host               string
	Port               int
	AuthMethod         AuthMethodType
	Username           string
	Password           string
	Key                string
	KeyPassphrase      string
	KeyCertificate     string
	HostKeyCheckPolicy HostKeyCheckPolicyType
	HostKey            string
}

type Config struct {
	ServerConfig
	JumpServers []ServerConfig
}

func NewServerConfig() *ServerConfig {
	return &ServerConfig{
		Port:               defaultPort,
		AuthMethod:         defaultAuthMethod,
		Username:           defaultUsername,
		HostKeyCheckPolicy: defaultHostKeyCheckPolicy,
	}
}

func NewDefaultConfig() *Config {
	return &Config{
		ServerConfig: *NewServerConfig(),
	}
}
