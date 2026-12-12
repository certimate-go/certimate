package email

import (
	"context"
	"fmt"
	"html"
	"log/slog"
	"regexp"
	"strings"

	"github.com/microcosm-cc/bluemonday"

	"github.com/certimate-go/certimate/internal/tools/smtp"
	"github.com/certimate-go/certimate/pkg/core"
)

type (
	Provider     = core.Notifier
	NotifyResult = core.NotifierNotifyResult
)

type NotifierConfig struct {
	// SMTP 服务器地址。
	SmtpHost string `json:"smtpHost"`
	// SMTP 服务器端口。
	// 零值时根据是否启用 TLS 决定。
	SmtpPort int32 `json:"smtpPort"`
	// 是否启用 TLS。
	SmtpTls bool `json:"smtpTls"`
	// 用户名。
	Username string `json:"username,omitempty"`
	// 密码。
	Password string `json:"password,omitempty"`
	// 发件人邮箱。
	SenderAddress string `json:"senderAddress"`
	// 发件人显示名称。
	SenderName string `json:"senderName,omitempty"`
	// 收件人邮箱。
	ReceiverAddress string `json:"receiverAddress"`
	// 消息格式。
	// 可取值 [MESSAGE_FORMAT_PLAIN]、[MESSAGE_FORMAT_HTML]。
	// 零值时默认值 [MESSAGE_FORMAT_PLAIN]。
	MessageFormat string `json:"messageFormat,omitempty"`
	// 是否允许不安全的连接。
	AllowInsecureConnections bool `json:"allowInsecureConnections,omitempty"`
}

type Notifier struct {
	config *NotifierConfig
	logger *slog.Logger
}

var _ Provider = (*Notifier)(nil)

func NewNotifier(config *NotifierConfig) (*Notifier, error) {
	if config == nil {
		return nil, fmt.Errorf("the configuration of the notifier provider is nil")
	}

	return &Notifier{
		config: config,
		logger: slog.Default(),
	}, nil
}

func (n *Notifier) SetLogger(logger *slog.Logger) {
	if logger == nil {
		n.logger = slog.New(slog.DiscardHandler)
	} else {
		n.logger = logger
	}
}

func (n *Notifier) Notify(ctx context.Context, subject string, message string) (*NotifyResult, error) {
	clientCfg := smtp.NewDefaultConfig()
	clientCfg.Host = n.config.SmtpHost
	clientCfg.Port = int(n.config.SmtpPort)
	clientCfg.Username = n.config.Username
	clientCfg.Password = n.config.Password
	clientCfg.UseSsl = n.config.SmtpTls
	clientCfg.SkipTlsVerify = n.config.AllowInsecureConnections
	client, err := smtp.NewClient(clientCfg)
	if err != nil {
		return nil, fmt.Errorf("failed to create SMTP client: %w", err)
	}

	defer client.Close()

	msg := smtp.NewMessage()
	msg.Subject(subject)
	switch n.config.MessageFormat {
	case "", MESSAGE_FORMAT_PLAIN:
		msg.SetBodyString(smtp.MIMETypeTextPlain, message)
	case MESSAGE_FORMAT_HTML:
		// Mail clients prefer the last alternative (RFC 2046, section 5.1.4), so the HTML part comes after the plain text.
		msg.SetBodyString(smtp.MIMETypeTextPlain, htmlToPlainText(message))
		msg.AddAlternativeString(smtp.MIMETypeTextHTML, bluemonday.UGCPolicy().Sanitize(message))
	default:
		return nil, fmt.Errorf("unsupported message format: '%s'", n.config.MessageFormat)
	}

	if n.config.SenderName == "" {
		msg.From(n.config.SenderAddress)
	} else {
		msg.FromFormat(n.config.SenderName, n.config.SenderAddress)
	}
	msg.To(n.config.ReceiverAddress)

	if err := client.Send(ctx, msg); err != nil {
		return nil, fmt.Errorf("failed to send mail: %w", err)
	}

	return &NotifyResult{}, nil
}

// Matches the HTML tags that end a line, with the line break that may follow them in the source.
var htmlLineEndRegexp = regexp.MustCompile(`(?i)(?:<br\b[^>]*>|</(?:p|div|h[1-6]|li|tr)\s*>)[ \t]*\r?\n?`)

func htmlToPlainText(s string) string {
	s = htmlLineEndRegexp.ReplaceAllString(s, "\n")
	// The sanitizer returns HTML, where special characters are escaped.
	s = html.UnescapeString(bluemonday.StrictPolicy().Sanitize(s))
	return strings.TrimSpace(s)
}
