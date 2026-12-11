package pingwaf_console

import (
	"context"
	"crypto/tls"
	"fmt"
	"log/slog"

	"github.com/certimate-go/certimate/pkg/core"
	pingwafsdk "github.com/certimate-go/certimate/pkg/sdk3rd/pingwaf"
)

type (
	Provider     = core.Deployer
	DeployResult = core.DeployerDeployResult
)

type DeployerConfig struct {
	ServerUrl                string `json:"serverUrl"`
	Email                    string `json:"email"`
	Password                 string `json:"password"`
	AllowInsecureConnections bool   `json:"allowInsecureConnections,omitempty"`
}

type Deployer struct {
	config    *DeployerConfig
	logger    *slog.Logger
	sdkClient *pingwafsdk.Client
}

var _ Provider = (*Deployer)(nil)

func NewDeployer(config *DeployerConfig) (*Deployer, error) {
	if config == nil {
		return nil, fmt.Errorf("the configuration of the deployer provider is nil")
	}

	client, err := createSDKClient(config.ServerUrl, config.AllowInsecureConnections)
	if err != nil {
		return nil, fmt.Errorf("could not create client: %w", err)
	}

	return &Deployer{
		config:    config,
		logger:    slog.Default(),
		sdkClient: client,
	}, nil
}

func (d *Deployer) SetLogger(logger *slog.Logger) {
	if logger == nil {
		d.logger = slog.New(slog.DiscardHandler)
	} else {
		d.logger = logger
	}
}

func (d *Deployer) Deploy(ctx context.Context, certPEM, privkeyPEM string) (*DeployResult, error) {
	// 登录 PingWAF
	loginReq := &pingwafsdk.LoginRequest{
		Email:    d.config.Email,
		Password: d.config.Password,
	}
	loginResp, err := d.sdkClient.Login(loginReq)
	d.logger.Debug("sdk request 'Login PingWAF'", slog.Any("request", loginReq), slog.Any("response", loginResp))
	if err != nil {
		return nil, fmt.Errorf("failed to execute sdk request 'Login PingWAF': %w", err)
	}
	defer func() {
		d.sdkClient.Logout()
		d.logger.Debug("sdk clean login token")
	}()

	updateReq := &pingwafsdk.GlobalCertificateRequest{
		CertPem: certPEM,
		KeyPem:  privkeyPEM,
	}
	updateResp, err := d.sdkClient.UpdateSystemCertificate(updateReq)
	d.logger.Debug("sdk request 'UpdateSystemCertificate'", slog.Any("request", updateReq), slog.Any("response", updateResp))
	if err != nil {
		return nil, fmt.Errorf("failed to execute sdk request 'UpdateSystemCertificate': %w", err)
	}

	return &DeployResult{}, nil
}

func createSDKClient(serverUrl string, skipTlsVerify bool) (*pingwafsdk.Client, error) {
	client, err := pingwafsdk.NewClient(serverUrl)
	if err != nil {
		return nil, err
	}

	if skipTlsVerify {
		client.SetTLSConfig(&tls.Config{InsecureSkipVerify: true})
	}

	return client, nil
}
