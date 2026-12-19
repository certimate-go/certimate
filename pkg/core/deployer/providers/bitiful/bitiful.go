package bitiful

import (
	"context"
	"fmt"
	"log/slog"
	"strings"

	"github.com/certimate-go/certimate/pkg/core"
	cmgrimpl "github.com/certimate-go/certimate/pkg/core/certmgr/providers/bitiful"
)

type (
	Provider     = core.Deployer
	DeployResult = core.DeployerDeployResult
)

type DeployerConfig struct {
	// 缤纷云 API Token。
	ApiToken string `json:"apiToken"`
	// 缤纷云 API 端点。
	// 选填。默认 https://api.bitiful.com。
	ApiEndpoint string `json:"apiEndpoint,omitempty"`
	// 缤纷云证书名称。
	CertificateName string `json:"certificateName"`
}

type Deployer struct {
	config     *DeployerConfig
	logger     *slog.Logger
	sdkCertmgr core.Certmgr
}

var _ Provider = (*Deployer)(nil)

func NewDeployer(config *DeployerConfig) (*Deployer, error) {
	if config == nil {
		return nil, fmt.Errorf("the configuration of the deployer provider is nil")
	}

	pcertmgr, err := cmgrimpl.NewCertmgr(&cmgrimpl.CertmgrConfig{
		ApiToken:    config.ApiToken,
		ApiEndpoint: config.ApiEndpoint,
	})
	if err != nil {
		return nil, fmt.Errorf("could not create certmgr: %w", err)
	}

	return &Deployer{
		config:     config,
		logger:     slog.Default(),
		sdkCertmgr: pcertmgr,
	}, nil
}

func (d *Deployer) SetLogger(logger *slog.Logger) {
	if logger == nil {
		d.logger = slog.New(slog.DiscardHandler)
	} else {
		d.logger = logger
	}

	d.sdkCertmgr.SetLogger(logger)
}

func (d *Deployer) Deploy(ctx context.Context, certPEM, privkeyPEM string) (*DeployResult, error) {
	certName := strings.TrimSpace(d.config.CertificateName)
	if certName == "" {
		return nil, fmt.Errorf("config `certificateName` is required")
	}

	// 替换证书
	rplres, err := d.sdkCertmgr.Replace(ctx, certName, certPEM, privkeyPEM)
	if err != nil {
		return nil, fmt.Errorf("failed to replace certificate file: %w", err)
	} else {
		d.logger.Info("ssl certificate replaced", slog.Any("result", rplres))
	}

	return &DeployResult{}, nil
}
