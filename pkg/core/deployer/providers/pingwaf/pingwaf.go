package pingwaf

import (
	"context"
	"crypto/tls"
	"fmt"
	"log/slog"
	"strings"

	"github.com/certimate-go/certimate/pkg/core"
	pingwafsdk "github.com/certimate-go/certimate/pkg/sdk3rd/pingwaf"
	xcert "github.com/certimate-go/certimate/pkg/utils/cert"
)

type (
	Provider     = core.Deployer
	DeployResult = core.DeployerDeployResult
)

type DeployerConfig struct {
	ServerUrl                string   `json:"serverUrl"`
	Email                    string   `json:"email"`
	Password                 string   `json:"password"`
	AllowInsecureConnections bool     `json:"allowInsecureConnections,omitempty"`
	DeployTarget             string   `json:"deployTarget"`
	AutoCreateWhenNotMatch   bool     `json:"autoCreateWhenNotMatch,omitempty"`
	CertificateIds           []string `json:"certificateIds,omitempty"`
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

	switch d.config.DeployTarget {
	case DEPLOY_TARGET_AUTO_MATCH:
		err := d.deployCertificateAutoMatch(ctx, certPEM, privkeyPEM)
		if err != nil {
			return nil, err
		}
	case DEPLOY_TARGET_CERTIFICATE:
		if len(d.config.CertificateIds) == 0 {
			return nil, fmt.Errorf("certificateIds is empty")
		}
		err := d.deployCertificateByCertIds(certPEM, privkeyPEM, d.config.CertificateIds)
		if err != nil {
			return nil, err
		}
	default:
		return nil, fmt.Errorf("unknown target '%s'", d.config.DeployTarget)
	}

	return &DeployResult{}, nil
}

func (d *Deployer) getMatchCertIDByCertificate(ctx context.Context, certPEM string) ([]string, error) {
	certX509, err := xcert.ParseCertificateFromPEM(certPEM)
	if err != nil {
		return nil, err
	}

	dnsName := strings.Join(certX509.DNSNames, ",")

	var certIds []string
	certPage := 1
	certPageSize := 200
	for {
		select {
		case <-ctx.Done():
			return nil, ctx.Err()
		default:
		}
		req := &pingwafsdk.PageParams{
			Page:     certPage,
			PageSize: certPageSize,
		}
		resp, err := d.sdkClient.ListGlobalCertificates(req)
		d.logger.Debug("sdk request 'CertificateSearch'", slog.Any("request", req), slog.Any("response", resp))
		if err != nil {
			return nil, err
		}

		if resp.Items == nil {
			break
		}

		for _, certItem := range resp.Items {
			if dnsName == certItem.Domain {
				certIds = append(certIds, certItem.ID)
			}
		}

		if resp.Total <= certPage*certPageSize {
			break
		}
		certPage++
	}
	return certIds, nil
}

func (d *Deployer) deployCertificateAutoMatch(ctx context.Context, certPEM, privkeyPEM string) error {
	certIds, err := d.getMatchCertIDByCertificate(ctx, certPEM)
	if err != nil {
		return err
	}
	d.logger.Debug("sdk request 'MatchCert'", slog.Any("count", len(certIds)), slog.Any("ids", certIds))

	certificateReq := &pingwafsdk.GlobalCertificateRequest{
		CertPem: certPEM,
		KeyPem:  privkeyPEM,
	}

	if len(certIds) > 0 {
		return d.deployCertificateByCertIds(certPEM, privkeyPEM, certIds)
	}
	if d.config.AutoCreateWhenNotMatch {
		// 自动创建
		resp, err := d.sdkClient.CreateGlobalCertificate(certificateReq)
		d.logger.Debug("sdk request 'CreateGlobalCertificate'", slog.Any("request", certificateReq), slog.Any("response", resp))
		if err != nil {
			return err
		}
		return nil
	}
	return fmt.Errorf("no matching certificate found")
}

func (d *Deployer) deployCertificateByCertIds(certPEM, privkeyPEM string, certIds []string) error {
	certificateReq := &pingwafsdk.GlobalCertificateRequest{
		CertPem: certPEM,
		KeyPem:  privkeyPEM,
	}
	for _, certID := range certIds {
		resp, err := d.sdkClient.UpdateGlobalCertificate(certificateReq, certID)
		d.logger.Debug("sdk request 'UpdateGlobalCertificate'", slog.Any("cert_id", certID), slog.Any("request", certificateReq), slog.Any("response", resp))
		if err != nil {
			return err
		}
	}
	return nil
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
