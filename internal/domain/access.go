package domain

import (
	"time"
)

const CollectionNameAccess = "access"

type Access struct {
	Meta
	Name      string         `db:"name"     json:"name"`
	Provider  string         `db:"provider" json:"provider"`
	Config    map[string]any `db:"config"   json:"config"`
	Reserve   string         `db:"reserve"  json:"reserve,omitempty"`
	DeletedAt *time.Time     `db:"deleted" json:"deleted"`
}

type AccessConfigForACMEExternalAccountBinding struct {
	EabKid     string `json:"eabKid,omitempty"`
	EabHmacKey string `json:"eabHmacKey,omitempty"`
}

type AccessConfigForACMECA struct {
	AccessConfigForACMEExternalAccountBinding `json:",inline" mapstructure:",squash"`
	Endpoint                                  string `json:"endpoint"`
}

type AccessConfigForActalisSSL struct {
	AccessConfigForACMEExternalAccountBinding `json:",inline" mapstructure:",squash"`
}

type AccessConfigForAliyun struct {
	AccessKeyId     string `json:"accessKeyId"`
	AccessKeySecret string `json:"accessKeySecret"`
	ResourceGroupId string `json:"resourceGroupId,omitempty"`
}

type AccessConfigForAWS struct {
	AuthMethod      string `json:"authMethod"`
	AccessKeyId     string `json:"accessKeyId"`
	SecretAccessKey string `json:"secretAccessKey"`
}

type AccessConfigForAzure struct {
	TenantId          string `json:"tenantId"`
	ClientId          string `json:"clientId"`
	ClientSecret      string `json:"clientSecret"`
	SubscriptionId    string `json:"subscriptionId,omitempty"`
	ResourceGroupName string `json:"resourceGroupName,omitempty"`
	CloudName         string `json:"cloudName,omitempty"`
}

type AccessConfigForCloudflare struct {
	ApiToken        string `json:"apiToken"`
	ApiTokenForZone string `json:"apiTokenForZone,omitempty"`
}

type AccessConfigForEmail struct {
	SmtpHost                 string `json:"smtpHost"`
	SmtpPort                 int32  `json:"smtpPort"`
	SmtpTls                  bool   `json:"smtpTls"`
	Username                 string `json:"username"`
	Password                 string `json:"password"`
	SenderAddress            string `json:"senderAddress"`
	SenderName               string `json:"senderName"`
	ReceiverAddress          string `json:"receiverAddress,omitempty"`
	AllowInsecureConnections bool   `json:"allowInsecureConnections,omitempty"`
}

type AccessConfigForFTP struct {
	Host     string `json:"host"`
	Port     int32  `json:"port"`
	Username string `json:"username,omitempty"`
	Password string `json:"password,omitempty"`
}

type AccessConfigForGlobalSectigo struct {
	AccessConfigForACMEExternalAccountBinding `json:",inline" mapstructure:",squash"`
	ValidationType                            string `json:"validationType"`
}

type AccessConfigForGlobalSignAtlas struct {
	AccessConfigForACMEExternalAccountBinding `json:",inline" mapstructure:",squash"`
}

type AccessConfigForGoogleTrustServices struct {
	AccessConfigForACMEExternalAccountBinding `json:",inline" mapstructure:",squash"`
}

type AccessConfigForLiteSSL struct {
	AccessConfigForACMEExternalAccountBinding `json:",inline" mapstructure:",squash"`
}

type AccessConfigForS3 struct {
	Endpoint                 string `json:"endpoint"`
	AccessKey                string `json:"accessKey"`
	SecretKey                string `json:"secretKey"`
	SignatureVersion         string `json:"signatureVersion,omitempty"`
	UsePathStyle             bool   `json:"usePathStyle,omitempty"`
	AllowInsecureConnections bool   `json:"allowInsecureConnections,omitempty"`
}

type AccessConfigForSSH struct {
	AccessConfigForSSHServerConfig `json:",inline" mapstructure:",squash"`
	JumpServers                    []AccessConfigForSSHServerConfig `json:"jumpServers,omitempty"`
}

type AccessConfigForSSHServerConfig struct {
	Host               string `json:"host"`
	Port               int32  `json:"port"`
	AuthMethod         string `json:"authMethod"`
	Username           string `json:"username"`
	Password           string `json:"password,omitempty"`
	Key                string `json:"key,omitempty"`
	KeyPassphrase      string `json:"keyPassphrase,omitempty"`
	KeyCertificate     string `json:"keyCertificate,omitempty"`
	HostKeyCheckPolicy string `json:"hostKeyCheckPolicy,omitempty"`
	HostKey            string `json:"hostKey,omitempty"`
}

type AccessConfigForSSLCom struct {
	AccessConfigForACMEExternalAccountBinding `json:",inline" mapstructure:",squash"`
}

type AccessConfigForTencentCloud struct {
	SecretId  string `json:"secretId"`
	SecretKey string `json:"secretKey"`
	ProjectId int64  `json:"projectId,omitempty"`
}

type AccessConfigForWebhook struct {
	Url                      string `json:"url"`
	Method                   string `json:"method,omitempty"`
	HeadersString            string `json:"headers,omitempty"`
	DataString               string `json:"data,omitempty"`
	AllowInsecureConnections bool   `json:"allowInsecureConnections,omitempty"`
}

type AccessConfigForZeroSSL struct {
	AccessConfigForACMEExternalAccountBinding `json:",inline" mapstructure:",squash"`
}
