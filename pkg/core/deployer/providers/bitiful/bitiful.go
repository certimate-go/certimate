package bitiful

import (
	"context"
	"fmt"
	"log/slog"
	"strings"

	"github.com/samber/lo"

	"github.com/certimate-go/certimate/pkg/core"
	bitifulsdk "github.com/certimate-go/certimate/pkg/sdk3rd/bitiful"
)

type (
	Provider     = core.Deployer
	DeployResult = core.DeployerDeployResult
)

type DeployerConfig struct {
	// 缤纷云 API Token。
	ApiToken string `json:"apiToken"`
	// 部署目标。
	DeployTarget string `json:"deployTarget"`
	// 证书名称。
	// 部署目标为 [DEPLOY_TARGET_CERTIFICATE] 时必填。
	CertificateName string `json:"certificateName,omitempty"`
}

type Deployer struct {
	config    *DeployerConfig
	logger    *slog.Logger
	sdkClient *bitifulsdk.Client
}

var _ Provider = (*Deployer)(nil)

func NewDeployer(config *DeployerConfig) (*Deployer, error) {
	if config == nil {
		return nil, fmt.Errorf("the configuration of the deployer provider is nil")
	}

	client, err := createSDKClient(config.ApiToken)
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
	// 根据部署目标决定业务流程
	switch d.config.DeployTarget {
	case DEPLOY_TARGET_CERTIFICATE:
		if err := d.deployToCertificate(ctx, certPEM, privkeyPEM); err != nil {
			return nil, err
		}

	default:
		return nil, fmt.Errorf("unsupported deploy target '%s'", d.config.DeployTarget)
	}

	return &DeployResult{}, nil
}

func (d *Deployer) deployToCertificate(ctx context.Context, certPEM, privkeyPEM string) error {
	certName := strings.TrimSpace(d.config.CertificateName)
	if certName == "" {
		return fmt.Errorf("config `certificateName` is required")
	}

	// 替换证书
	// REF: https://docs.bitiful.com/developer/api/certs/update-cert
	updateCertReq := &bitifulsdk.UpdateCertRequest{
		CertName:       lo.ToPtr(certName),
		CertContent:    lo.ToPtr(certPEM),
		CertPrivateKey: lo.ToPtr(privkeyPEM),
	}
	updateCertResp, err := d.sdkClient.UpdateCertWithContext(ctx, updateCertReq)
	d.logger.Debug("sdk request 'cert.Update'", slog.Any("request", updateCertReq), slog.Any("response", updateCertResp))
	if err != nil {
		return fmt.Errorf("failed to execute sdk request 'cert.Update': %w", err)
	}

	return nil
}

func createSDKClient(apiToken string) (*bitifulsdk.Client, error) {
	client, err := bitifulsdk.NewClient(
		bitifulsdk.WithApiToken(apiToken),
	)
	if err != nil {
		return nil, err
	}

	return client, nil
}
