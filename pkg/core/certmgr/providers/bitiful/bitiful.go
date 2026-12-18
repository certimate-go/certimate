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
	Provider      = core.Certmgr
	UploadResult  = core.CertmgrUploadResult
	ReplaceResult = core.CertmgrReplaceResult
)

type CertmgrConfig struct {
	// 缤纷云 API Token。
	ApiToken string `json:"apiToken"`
	// 缤纷云 API 端点。
	// 选填。默认 https://api.bitiful.com。
	ApiEndpoint string `json:"apiEndpoint,omitempty"`
}

type Certmgr struct {
	config    *CertmgrConfig
	logger    *slog.Logger
	sdkClient *bitifulsdk.Client
}

var _ Provider = (*Certmgr)(nil)

func NewCertmgr(config *CertmgrConfig) (*Certmgr, error) {
	if config == nil {
		return nil, fmt.Errorf("the configuration of the certmgr provider is nil")
	}

	client, err := createSDKClient(config.ApiToken, config.ApiEndpoint)
	if err != nil {
		return nil, fmt.Errorf("could not create client: %w", err)
	}

	return &Certmgr{
		config:    config,
		logger:    slog.Default(),
		sdkClient: client,
	}, nil
}

func (c *Certmgr) SetLogger(logger *slog.Logger) {
	if logger == nil {
		c.logger = slog.New(slog.DiscardHandler)
	} else {
		c.logger = logger
	}
}

func (c *Certmgr) Upload(ctx context.Context, certPEM, privkeyPEM string) (*UploadResult, error) {
	return nil, core.ErrUnsupported
}

func (c *Certmgr) Replace(ctx context.Context, certIdOrName string, certPEM, privkeyPEM string) (*ReplaceResult, error) {
	certName := strings.TrimSpace(certIdOrName)
	if certName == "" {
		return nil, fmt.Errorf("certificate name is empty")
	}

	// 替换证书
	// REF: https://docs.bitiful.com/developer/api/certs/update-cert
	updateCertReq := &bitifulsdk.UpdateCertRequest{
		CertName:       lo.ToPtr(certName),
		CertContent:    lo.ToPtr(certPEM),
		CertPrivateKey: lo.ToPtr(privkeyPEM),
	}
	updateCertResp, err := c.sdkClient.UpdateCertWithContext(ctx, updateCertReq)
	c.logger.Debug("sdk request 'cert.Update'", slog.Any("request", updateCertReq), slog.Any("response", updateCertResp))
	if err != nil {
		return nil, fmt.Errorf("failed to execute sdk request 'cert.Update': %w", err)
	}

	return &ReplaceResult{
		ExtendedData: map[string]any{
			"certId":  updateCertResp.CertId,
			"changed": updateCertResp.Changed,
		},
	}, nil
}

func createSDKClient(apiToken, apiEndpoint string) (*bitifulsdk.Client, error) {
	opts := []bitifulsdk.OptionsFunc{
		bitifulsdk.WithApiToken(apiToken),
	}
	if apiEndpoint != "" {
		opts = append(opts, bitifulsdk.WithEndpoint(apiEndpoint))
	}

	client, err := bitifulsdk.NewClient(opts...)
	if err != nil {
		return nil, err
	}

	return client, nil
}
