package volcenginewaf

import (
	"context"
	"fmt"
	"log/slog"
	"strings"

	"github.com/samber/lo"
	ve "github.com/volcengine/volcengine-go-sdk/volcengine"
	vesession "github.com/volcengine/volcengine-go-sdk/volcengine/session"

	vewaf "github.com/certimate-go/certimate/pkg/sdk3rd-trimmed/github.com/volcengine/volcengine-go-sdk/service/waf"

	"github.com/certimate-go/certimate/pkg/core"
	cmgrimpl "github.com/certimate-go/certimate/pkg/core/certmgr/providers/volcengine-certcenter"
)

type (
	Provider     = core.Deployer
	DeployResult = core.DeployerDeployResult
)

type DeployerConfig struct {
	// 火山引擎 AccessKeyId。
	AccessKeyId string `json:"accessKeyId"`
	// 火山引擎 SecretAccessKey。
	SecretAccessKey string `json:"secretAccessKey"`
	// 火山引擎项目名称。
	ProjectName string `json:"projectName,omitempty"`
	// 火山引擎地域。
	Region string `json:"region"`
	// WAF 接入模式。
	AccessMode string `json:"accessMode"`
	// 加速域名（支持泛域名）。
	Domain string `json:"domain"`
}

type Deployer struct {
	config     *DeployerConfig
	logger     *slog.Logger
	sdkClient  *vewaf.WAF
	sdkCertmgr core.Certmgr
}

type listDomainRawOutput struct {
	Data []map[string]interface{}
}

var _ Provider = (*Deployer)(nil)

func NewDeployer(config *DeployerConfig) (*Deployer, error) {
	if config == nil {
		return nil, fmt.Errorf("the configuration of the deployer provider is nil")
	}

	client, err := createSDKClient(config.AccessKeyId, config.SecretAccessKey, config.Region)
	if err != nil {
		return nil, fmt.Errorf("could not create client: %w", err)
	}

	pcertmgr, err := cmgrimpl.NewCertmgr(&cmgrimpl.CertmgrConfig{
		AccessKeyId:     config.AccessKeyId,
		SecretAccessKey: config.SecretAccessKey,
		ProjectName:     config.ProjectName,
		Region:          config.Region,
	})
	if err != nil {
		return nil, fmt.Errorf("could not create certmgr: %w", err)
	}

	return &Deployer{
		config:     config,
		logger:     slog.Default(),
		sdkClient:  client,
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
	// 上传证书
	upres, err := d.sdkCertmgr.Upload(ctx, certPEM, privkeyPEM)
	if err != nil {
		return nil, fmt.Errorf("failed to upload certificate file: %w", err)
	} else {
		d.logger.Info("ssl certificate uploaded", slog.Any("result", upres))
	}

	// 根据接入方式决定部署方式
	switch d.config.AccessMode {
	case ACCESS_MODE_CNAME:
		if err := d.deployWithCNAME(ctx, upres.CertId); err != nil {
			return nil, err
		}

	default:
		return nil, fmt.Errorf("unsupported access mode '%s'", d.config.AccessMode)
	}

	return &DeployResult{}, nil
}

func (d *Deployer) deployWithCNAME(ctx context.Context, cloudCertId string) error {
	if d.config.Domain == "" {
		return fmt.Errorf("config `domain` is required")
	}

	// 查询云 WAF 实例防护网站信息
	// REF: https://www.volcengine.com/docs/6511/1214827
	listDomainReq := &vewaf.ListDomainInput{
		ProjectName:   lo.EmptyableToPtr(d.config.ProjectName),
		Region:        ve.String(d.config.Region),
		Domain:        ve.String(d.config.Domain),
		AccurateQuery: ve.Int32(1),
		Page:          ve.Int32(1),
		PageSize:      ve.Int32(1),
	}
	listDomainResp := &listDomainRawOutput{}
	err := d.sdkClient.ListDomainRawWithContext(ctx, listDomainReq, listDomainResp)
	d.logger.Debug("sdk request 'waf.ListDomain'", slog.Any("request", listDomainReq), slog.Any("response", listDomainResp))
	if err != nil {
		return fmt.Errorf("failed to execute sdk request 'waf.ListDomain': %w", err)
	} else if len(listDomainResp.Data) == 0 {
		return fmt.Errorf("could not find domain '%s'", d.config.Domain)
	}

	// 更新云 WAF 实例的防护网站信息
	// REF: https://www.volcengine.com/docs/6511/1214835
	domainInfo := listDomainResp.Data[0]
	updateDomainReq := copyUpdateDomainConfig(domainInfo)
	if _, ok := updateDomainReq["ProjectName"]; !ok && d.config.ProjectName != "" {
		updateDomainReq["ProjectName"] = d.config.ProjectName
	}
	if _, ok := updateDomainReq["Region"]; !ok {
		updateDomainReq["Region"] = d.config.Region
	}
	if _, ok := updateDomainReq["Domain"]; !ok {
		updateDomainReq["Domain"] = d.config.Domain
	}
	updateDomainReq["VolcCertificateID"] = cloudCertId
	updateDomainReq["CertificatePlatform"] = "certificate-service"

	updateDomainResp, err := d.sdkClient.UpdateDomainRawWithContext(ctx, updateDomainReq)
	d.logger.Debug("sdk request 'waf.UpdateDomain'", slog.Any("request", updateDomainReq), slog.Any("response", updateDomainResp))
	if err != nil {
		return fmt.Errorf("failed to execute sdk request 'waf.UpdateDomain': %w", err)
	}

	return nil
}

// UpdateDomain 使用全量配置更新。使用原始 JSON 复制字段，避免 SDK 丢弃新增的嵌套配置。
func copyUpdateDomainConfig(domainInfo map[string]interface{}) map[string]interface{} {
	fields := []string{
		"ProjectName",
		"Region",
		"Domain",
		"AccessMode",
		"BackendGroups",
		"ClientIPLocation",
		"ClientMaxBodySize",
		"CloudAccessConfig",
		"CustomHeader",
		"CustomSNI",
		"EnableCustomRedirect",
		"EnableHTTP2",
		"EnableIPv6",
		"EnableSNI",
		"KeepAliveRequest",
		"KeepAliveTimeOut",
		"LBAlgorithm",
		"ProtocolFollow",
		"ProtocolPorts",
		"ProxyConfig",
		"ProxyConnectTimeOut",
		"ProxyKeepAlive",
		"ProxyKeepAliveTimeOut",
		"ProxyReadTimeOut",
		"ProxyRetry",
		"ProxyWriteTimeOut",
		"PublicRealServer",
		"RedirectHTTPS",
		"SSLCiphers",
		"SSLProtocols",
		"TLSEnable",
		"TLSFieldsConfig",
		"TrafficTagConfig",
		"VpcID",
	}

	out := make(map[string]interface{}, len(fields)+3)
	for _, field := range fields {
		if value, ok := domainInfo[field]; ok {
			out[field] = value
		}
	}

	// ListDomain 将协议返回为逗号分隔字符串，UpdateDomain 则需要字符串数组。
	if protocols, ok := domainInfo["Protocols"].(string); ok {
		out["Protocols"] = strings.Split(protocols, ",")
	}

	return out
}

func createSDKClient(accessKeyId, secretAccessKey, region string) (*vewaf.WAF, error) {
	config := ve.NewConfig().
		WithAkSk(accessKeyId, secretAccessKey).
		WithRegion(region)

	session, err := vesession.NewSession(config)
	if err != nil {
		return nil, err
	}

	client := vewaf.New(session)
	return client, nil
}
