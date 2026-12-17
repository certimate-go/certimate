package engine

import (
	"crypto/x509"
	"fmt"
	"log/slog"
	"maps"
	"math"
	"runtime"
	"slices"
	"strings"
	"time"

	"github.com/go-acme/lego/v5/acme"
	"github.com/go-acme/lego/v5/acme/api"
	legocert "github.com/go-acme/lego/v5/certificate"
	"github.com/go-acme/lego/v5/lego"
	"github.com/samber/lo"
	"github.com/xhit/go-str2duration/v2"

	"github.com/certimate-go/certimate/internal/certacme"
	"github.com/certimate-go/certimate/internal/domain"
	"github.com/certimate-go/certimate/internal/pluginhost"
	"github.com/certimate-go/certimate/internal/repository"
	"github.com/certimate-go/certimate/internal/settings"
	"github.com/certimate-go/certimate/internal/tools/mproc"
	"github.com/certimate-go/certimate/pkg/plugin"
	xcert "github.com/certimate-go/certimate/pkg/utils/cert"
	xcertkey "github.com/certimate-go/certimate/pkg/utils/cert/key"
	xenv "github.com/certimate-go/certimate/pkg/utils/env"
)

var envMultiProc = true

func init() {
	envMultiProc = xenv.GetOrDefaultBool("CERTIMATE_WORKFLOW_MULTIPROC", true)
}

const (
	BizApplyKeySourceAuto   = "auto"
	BizApplyKeySourceReuse  = "reuse"
	BizApplyKeySourceCustom = "custom"
)

/**
 * Outputs:
 *   - ref: "certificate": string
 *
 * Variables:
 *   - "node.skipped": boolean
 *   - "certificate.commanName": string
 *   - "certificate.subjectAltNames": string
 *   - "certificate.notBefore": datetime
 *   - "certificate.notAfter": datetime
 *   - "certificate.hoursLeft": number
 *   - "certificate.daysLeft": number
 *   - "certificate.validity": boolean
 */
type bizApplyNodeExecutor struct {
	nodeExecutor

	accessRepo      accessRepository
	acmeAccountRepo acmeAccountRepository
	certificateRepo certificateRepository
	wfoutputRepo    workflowOutputRepository
}

func (ne *bizApplyNodeExecutor) Execute(execCtx *NodeExecutionContext) (*NodeExecutionResult, error) {
	execRes := newNodeExecutionResult(execCtx.Node)

	nodeCfg := execCtx.Node.Data.Config.AsBizApply()
	ne.logger.Info("ready to request certificate ...", slog.Any("config", nodeCfg))

	// 查询上次执行结果
	lastOutput, lastCertificate, err := ne.getLastOutputArtifacts(execCtx)
	if err != nil {
		return execRes, err
	} else {
		if lastOutput != nil {
			ne.logger.Info(fmt.Sprintf("found last node output #%s record", lastOutput.RunId))
		}

		if lastCertificate != nil {
			ne.setOuputsOfResult(execCtx, execRes, lastCertificate, false)
			ne.setVariablesOfResult(execCtx, execRes, lastCertificate)
			ne.logger.Info(fmt.Sprintf("found last certificate #%s record", lastCertificate.Id))
		}
	}

	// 检测是否可以跳过本次执行
	if skippable, reason := ne.checkCanSkip(execCtx, lastOutput, lastCertificate); skippable {
		ne.logger.Info(fmt.Sprintf("skip this application, because %s", reason))

		execRes.AddVariableWithScope(execCtx.Node.Id, stateVarKeyNodeSkipped, true, stateValTypeBoolean)
		return execRes, nil
	} else {
		if reason != "" {
			ne.logger.Info(fmt.Sprintf("re-apply, because %s", reason))
		} else {
			ne.logger.Info("no found last requested certificate, begin to apply")
		}

		execRes.AddVariableWithScope(execCtx.Node.Id, stateVarKeyNodeSkipped, false, stateValTypeBoolean)
	}

	// 申请证书
	obtainResp, err := ne.execObtainCertificate(execCtx, &nodeCfg, lastCertificate)
	if err != nil {
		return execRes, err
	}

	// 保存证书实体
	certificate := &domain.Certificate{
		Source:             domain.CertificateSourceTypeRequest,
		Certificate:        obtainResp.FullChainCertificate,
		PrivateKey:         obtainResp.PrivateKey,
		IssuerCertificate:  obtainResp.IssuerCertificate,
		CA:                 obtainResp.CAProvider.String(),
		ACMEAccountUrl:     obtainResp.ACMEAccountUrl,
		ACMECertificateUrl: obtainResp.ACMECertificateUrl,
		WorkflowId:         execCtx.WorkflowId,
		WorkflowRunId:      execCtx.RunId,
		WorkflowNodeId:     execCtx.Node.Id,
	}
	certificate.PopulateFromPEM(obtainResp.FullChainCertificate, obtainResp.PrivateKey)
	if certificate, err := ne.certificateRepo.Save(execCtx.Context(), certificate); err != nil {
		ne.logger.Warn("could not save certificate")
		return execRes, err
	} else {
		ne.logger.Info("certificate saved", slog.String("recordId", certificate.Id))
	}

	// 保存 ARI 替换状态
	if lastCertificate != nil && obtainResp.ARIReplaced {
		lastCertificate.IsRenewed = true
		ne.certificateRepo.Save(execCtx.Context(), lastCertificate)
	}

	// 节点输出
	ne.setOuputsOfResult(execCtx, execRes, certificate, true)
	ne.setVariablesOfResult(execCtx, execRes, certificate)

	ne.logger.Info("application completed")
	return execRes, nil
}

func (ne *bizApplyNodeExecutor) getLastOutputArtifacts(execCtx *NodeExecutionContext) (*domain.WorkflowOutput, *domain.Certificate, error) {
	lastOutput, err := ne.wfoutputRepo.GetByWorkflowIdAndNodeId(execCtx.Context(), execCtx.WorkflowId, execCtx.Node.Id)
	if err != nil && !domain.IsRecordNotFoundError(err) {
		return nil, nil, fmt.Errorf("failed to get last output record of node #%s: %w", execCtx.Node.Id, err)
	}

	if lastOutput != nil {
		lastCertificate, err := ne.certificateRepo.GetByWorkflowRunIdAndNodeId(execCtx.Context(), lastOutput.RunId, lastOutput.NodeId)
		if err != nil && !domain.IsRecordNotFoundError(err) {
			return lastOutput, nil, fmt.Errorf("failed to get last certificate record of node #%s: %w", execCtx.Node.Id, err)
		}

		return lastOutput, lastCertificate, nil
	}

	return lastOutput, nil, nil
}

func (ne *bizApplyNodeExecutor) checkCanSkip(execCtx *NodeExecutionContext, lastOutput *domain.WorkflowOutput, lastCertificate *domain.Certificate) (_skip bool, _reason string) {
	thisNodeCfg := execCtx.Node.Data.Config.AsBizApply()

	if lastOutput != nil && lastOutput.Succeeded {
		// 比较和上次申请时的关键配置（即影响证书签发的）参数是否一致
		lastNodeCfg := lastOutput.NodeConfig.AsBizApply()
		if thisNodeCfg.ChallengeType != lastNodeCfg.ChallengeType || thisNodeCfg.DNSPersistAccountId != lastNodeCfg.DNSPersistAccountId {
			return false, "the challenge type or persistent DNS account changed"
		}

		if !slices.Equal(thisNodeCfg.Domains, lastNodeCfg.Domains) {
			return false, "the configuration item 'Domains' changed"
		}
		if !slices.Equal(thisNodeCfg.IPAddrs, lastNodeCfg.IPAddrs) {
			return false, "the configuration item 'IPAddrs' changed"
		}
		if thisNodeCfg.ContactEmail != lastNodeCfg.ContactEmail {
			return false, "the configuration item 'ContactEmail' changed"
		}
		if thisNodeCfg.Provider != lastNodeCfg.Provider {
			return false, "the configuration item 'Provider' changed"
		}
		if thisNodeCfg.ProviderAccessId != lastNodeCfg.ProviderAccessId {
			return false, "the configuration item 'ProviderAccessId' changed"
		}
		if !maps.Equal(thisNodeCfg.ProviderConfig, lastNodeCfg.ProviderConfig) {
			return false, "the configuration item 'ProviderConfig' changed"
		}
		if thisNodeCfg.CAProvider != lastNodeCfg.CAProvider {
			return false, "the configuration item 'CAProvider' changed"
		}
		if thisNodeCfg.CAProviderAccessId != lastNodeCfg.CAProviderAccessId {
			return false, "the configuration item 'CAProviderAccessId' changed"
		}
		if !maps.Equal(thisNodeCfg.CAProviderConfig, lastNodeCfg.CAProviderConfig) {
			return false, "the configuration item 'CAProviderConfig' changed"
		}
		if thisNodeCfg.KeyAlgorithm != lastNodeCfg.KeyAlgorithm {
			return false, "the configuration item 'KeyAlgorithm' changed"
		}
		if thisNodeCfg.KeySource == BizApplyKeySourceCustom && thisNodeCfg.KeyContent != lastNodeCfg.KeyContent {
			return false, "the configuration item 'KeyContent' changed"
		}
		if thisNodeCfg.ValidityLifetime != lastNodeCfg.ValidityLifetime {
			return false, "the configuration item 'ValidityLifetime' changed"
		}
		if thisNodeCfg.PreferredChain != lastNodeCfg.PreferredChain {
			return false, "the configuration item 'PreferredChain' changed"
		}
		if thisNodeCfg.ACMEProfile != lastNodeCfg.ACMEProfile {
			return false, "the configuration item 'ACMEProfile' changed"
		}
		if thisNodeCfg.DisableCommonName != lastNodeCfg.DisableCommonName {
			return false, "the configuration item 'DisableCommonName' changed"
		}
	}

	if lastCertificate != nil {
		if lastCertificate.IsRevoked {
			return false, "the last requested certificate has been revoked"
		}

		now := time.Now()
		ariTriggered := false
		if !thisNodeCfg.DisableARI {
			ariTriggered = ne.evaluateARI(now, lastCertificate, func() (*certacme.ARIInfo, error) {
				return ne.getARIInfoForCertificate(execCtx, lastCertificate)
			})
		}

		renewalInterval := time.Duration(thisNodeCfg.SkipBeforeExpiryDays) * time.Hour * 24
		expirationTime := time.Until(lastCertificate.ValidityNotAfter)
		daysLeft := int(math.Floor(expirationTime.Hours() / 24))
		staticTriggered := expirationTime <= renewalInterval
		if !ariTriggered && !staticTriggered {
			daysUntilRenewal := int(math.Ceil((expirationTime - renewalInterval).Hours() / 24))
			return true, fmt.Sprintf("the last requested certificate expires in %d day(s), a renewal will be performed when the remaining validity is less than %d day(s), and the next renewal will be in %d day(s)", daysLeft, thisNodeCfg.SkipBeforeExpiryDays, daysUntilRenewal)
		}

		switch {
		case ariTriggered && staticTriggered:
			return false, fmt.Sprintf("the last requested certificate expires in %d day(s), renewal triggered by both ARI suggestedWindow and SkipBeforeExpiryDays threshold", daysLeft)
		case ariTriggered:
			return false, fmt.Sprintf("the last requested certificate expires in %d day(s), renewal triggered by ARI suggestedWindow", daysLeft)
		default:
			return false, fmt.Sprintf("the last requested certificate expires in %d day(s), renewal triggered by SkipBeforeExpiryDays threshold", daysLeft)
		}
	}

	return false, ""
}

func (ne *bizApplyNodeExecutor) execObtainCertificate(execCtx *NodeExecutionContext, nodeCfg *domain.WorkflowNodeConfigForBizApply, lastCertificate *domain.Certificate) (*certacme.ObtainCertificateResponse, error) {
	// 读取私钥算法
	// 如果复用私钥，则保持算法一致
	keyAlgorithm := domain.CertificateKeyAlgorithmType(nodeCfg.KeyAlgorithm)
	switch nodeCfg.KeySource {
	case BizApplyKeySourceAuto:
		break
	case BizApplyKeySourceReuse:
		if lastCertificate != nil {
			keyAlgorithm = lastCertificate.KeyAlgorithm
		}
	case BizApplyKeySourceCustom:
		privkey, err := xcert.ParsePrivateKeyFromPEM(nodeCfg.KeyContent)
		if err != nil {
			return nil, fmt.Errorf("could not parse custom private key: %w", err)
		} else {
			privkeyAlg, privkeySize, _ := xcertkey.GetPrivateKeyAlgorithm(privkey)
			switch privkeyAlg {
			case x509.RSA:
				if nodeCfg.KeyAlgorithm != fmt.Sprintf("RSA%d", privkeySize) {
					return nil, fmt.Errorf("could not parse custom private key: unsupported algorithm or key size")
				}
			case x509.ECDSA:
				if nodeCfg.KeyAlgorithm != fmt.Sprintf("EC%d", privkeySize) {
					return nil, fmt.Errorf("could not parse custom private key: unsupported algorithm or key size")
				}
			default:
				return nil, fmt.Errorf("could not parse custom private key: unsupported algorithm")
			}
		}
	}

	// 读取质询提供商授权
	providerAccessConfig := make(map[string]any)
	if nodeCfg.ChallengeType != domain.ACMEChallengeDNSPersist01 && nodeCfg.ProviderAccessId != "" {
		if access, err := ne.accessRepo.GetById(execCtx.Context(), nodeCfg.ProviderAccessId); err != nil {
			return nil, fmt.Errorf("failed to get access #%s record: %w", nodeCfg.ProviderAccessId, err)
		} else {
			providerAccessConfig = access.Config
		}
	}

	// 读取证书颁发机构授权
	caAccessConfig := make(map[string]any)
	var caAccess *domain.Access
	if nodeCfg.CAProviderAccessId != "" {
		access, err := ne.accessRepo.GetById(execCtx.Context(), nodeCfg.CAProviderAccessId)
		if err != nil {
			return nil, fmt.Errorf("failed to get access #%s record: %w", nodeCfg.CAProviderAccessId, err)
		}
		caAccess = access
		caAccessConfig = access.Config
	}

	caAccessHadEAB := false
	if caAccess != nil {
		if v, _ := caAccess.Config["eabKid"].(string); v != "" {
			caAccessHadEAB = true
		}
	}
	globalHadEAB := false
	if nodeCfg.CAProvider == "" {
		globalSettingsForSSLProvider := settings.GetGlobalSettingsForSSLProvider()
		if providerConfig := globalSettingsForSSLProvider.Configs[globalSettingsForSSLProvider.Provider]; providerConfig != nil {
			if v, _ := providerConfig["eabKid"].(string); v != "" {
				globalHadEAB = true
			}
		}
	}

	// 初始化 ACME 配置项
	acmeOpts := &certacme.ACMEConfigOptions{
		CAProvider:               domain.CAProviderType(nodeCfg.CAProvider),
		CAProviderAccessConfig:   caAccessConfig,
		CAProviderExtendedConfig: nodeCfg.CAProviderConfig,
		CertifierKeyAlgorithm:    keyAlgorithm,
	}
	acmeCfg, err := certacme.CreateACMEConfig(execCtx.Context(), acmeOpts)
	if err != nil {
		ne.logger.Warn("could not initialize acme config")
		return nil, err
	} else {
		ne.logger.Info("acme config initialized", slog.String("acmeDirUrl", acmeCfg.CADirUrl))
	}

	// 初始化 ACME 账户
	// 注意此步骤仍需在主进程中进行，以保证并发安全
	var acmeAcct *certacme.ACMEAccount
	if nodeCfg.ChallengeType == domain.ACMEChallengeDNSPersist01 {
		if nodeCfg.DNSPersistAccountId == "" {
			return nil, fmt.Errorf("generate DNS-PERSIST-01 TXT records before running this workflow")
		}
		acmeAcct, err = ne.acmeAccountRepo.GetById(execCtx.Context(), nodeCfg.DNSPersistAccountId)
		if err == nil && (acmeAcct.CA != acmeCfg.CAProvider.String() || acmeAcct.ACMEDirectoryUrl != acmeCfg.CADirUrl || acmeAcct.Email != nodeCfg.ContactEmail) {
			return nil, fmt.Errorf("the DNS-PERSIST-01 account no longer matches the CA or contact email; generate TXT records again")
		}
	} else {
		acmeAcct, err = certacme.CreateACMEAccountWithSingleFlight(execCtx.Context(), acmeCfg, nodeCfg.ContactEmail)
	}
	if err != nil {
		ne.logger.Warn("could not initialize acme account")
		return nil, err
	} else {
		ne.logger.Info("acme account initialized", slog.String("acmeAcctUrl", acmeAcct.ACMEAccountUrl))
	}

	if acmeCfg.EABKid != "" {
		if caAccess != nil && !caAccessHadEAB {
			caAccess.Config["eabKid"] = acmeCfg.EABKid
			caAccess.Config["eabHmacKey"] = acmeCfg.EABHmacKey
			if _, err := ne.accessRepo.Save(execCtx.Context(), caAccess); err != nil {
				ne.logger.Warn("could not persist the acquired acme eab credentials to the access record")
			}
		} else if nodeCfg.CAProvider == "" && !globalHadEAB {
			globalSettingsForSSLProvider := settings.GetGlobalSettingsForSSLProvider()
			providerConfig := globalSettingsForSSLProvider.Configs[acmeCfg.CAProvider]
			if providerConfig == nil {
				providerConfig = map[string]any{}
			}
			providerConfig["eabKid"] = acmeCfg.EABKid
			providerConfig["eabHmacKey"] = acmeCfg.EABHmacKey
			globalSettingsForSSLProvider.Configs[acmeCfg.CAProvider] = providerConfig
			if err := settings.SetGlobalSettingsForSSLProvider(&globalSettingsForSSLProvider); err != nil {
				ne.logger.Warn("could not persist the acquired acme eab credentials to the global settings")
			}
		}
	}

	// 构造证书申请请求
	obtainReq := &certacme.ObtainCertificateRequest{
		DomainOrIPs:    lo.Concat(nodeCfg.Domains, nodeCfg.IPAddrs),
		PrivateKeyType: keyAlgorithm.LegoKeyType(),
		PrivateKeyPEM: lo.
			If(nodeCfg.KeySource == BizApplyKeySourceAuto, "").
			ElseF(func() string {
				switch nodeCfg.KeySource {
				case BizApplyKeySourceReuse:
					if lastCertificate != nil {
						return lastCertificate.PrivateKey
					}
				case BizApplyKeySourceCustom:
					return nodeCfg.KeyContent
				}
				return ""
			}),
		ValidityNotAfter: lo.
			If(nodeCfg.ValidityLifetime == "", time.Time{}).
			ElseF(func() time.Time {
				duration, err := str2duration.ParseDuration(nodeCfg.ValidityLifetime)
				if err != nil {
					return time.Time{}
				}
				return time.Now().Add(duration)
			}),
		NoCommonName:                  nodeCfg.DisableCommonName,
		ChallengeType:                 nodeCfg.ChallengeType,
		Provider:                      domain.ACMEChallengeProviderType(nodeCfg.Provider),
		ProviderAccessId:              nodeCfg.ProviderAccessId,
		ProviderAccessConfig:          providerAccessConfig,
		ProviderExtendedConfig:        nodeCfg.ProviderConfig,
		DisableFollowCNAME:            nodeCfg.DisableFollowCNAME,
		Nameservers:                   nodeCfg.Nameservers,
		DnsPropagationWait:            nodeCfg.DnsPropagationWait,
		DnsPropagationTimeout:         nodeCfg.DnsPropagationTimeout,
		DnsPropagationPollingInterval: nodeCfg.DnsPropagationPollingInterval,
		DnsTTL:                        nodeCfg.DnsTTL,
		HttpDelayWait:                 nodeCfg.HttpDelayWait,
		PreferredChain:                nodeCfg.PreferredChain,
		ACMEProfile:                   nodeCfg.ACMEProfile,
		DisableARI:                    nodeCfg.DisableARI,
		ARIReplacesAccountUrl: lo.
			If(nodeCfg.DisableARI || lastCertificate == nil, "").
			ElseF(func() string {
				if lastCertificate.IsRenewed {
					return ""
				}
				return lastCertificate.ACMEAccountUrl
			}),
		ARIReplacesCertId: lo.
			If(nodeCfg.DisableARI || lastCertificate == nil, "").
			ElseF(func() string {
				if lastCertificate.IsRenewed {
					return ""
				}

				newCertSan := slices.Clone(nodeCfg.Domains)
				oldCertSan := strings.Split(lastCertificate.SubjectAltNames, ";")
				slices.Sort(newCertSan)
				slices.Sort(oldCertSan)
				if !slices.Equal(newCertSan, oldCertSan) {
					return ""
				}

				oldCertX509, err := xcert.ParseCertificateFromPEM(lastCertificate.Certificate)
				if err != nil {
					return ""
				}

				oldARICertId, _ := api.MakeARICertID(oldCertX509)
				return oldARICertId
			}),
	}

	// 构造证书申请时所需的 lego 配置项
	legoCertifierCfg := &lego.NewConfig(nil).Certificate
	globalSettingsForPersistence := settings.GetGlobalSettingsForSSLProvider()
	if globalSettingsForPersistence.Timeout > 0 {
		legoCertifierCfg.Timeout = time.Duration(globalSettingsForPersistence.Timeout) * time.Second
	}

	// 如果启用多进程模式，发送指令
	if envMultiProc {
		type InData struct {
			Request   *certacme.ObtainCertificateRequest `json:"request,omitempty"`
			DNSPlugin *plugin.DiscoveredPlugin           `json:"dnsPlugin,omitempty"`

			LegoAccount         *certacme.ACMEAccount   `json:"legoAccount,omitempty"`
			LegoCertifierConfig *lego.CertificateConfig `json:"legoCertifierConfig,omitempty"`
		}

		type OutData struct {
			Response *certacme.ObtainCertificateResponse `json:"response"`
		}

		dnsPlugin := pluginhost.GlobalCatalog().DNSPlugin(obtainReq.DNS01Provider())
		msender := mproc.NewSender[InData, OutData]("certapply", ne.logger)
		moutput, err := msender.SendWithContext(execCtx.Context(), &InData{
			Request:   obtainReq,
			DNSPlugin: dnsPlugin,

			LegoAccount:         acmeAcct,
			LegoCertifierConfig: legoCertifierCfg,
		})
		runtime.KeepAlive(dnsPlugin)
		if err != nil {
			ne.logger.Warn("could not obtain certificate")
			return nil, err
		}

		if moutput.Response != nil {
			return moutput.Response, nil
		} else {
			panic("unreachable")
		}
	}

	// 初始化 ACME 客户端
	acmeClient, err := certacme.NewACMEClientWithAccount(acmeAcct, func(legoCfg *lego.Config) error {
		legoCfg.Certificate = *legoCertifierCfg
		return nil
	})
	if err != nil {
		ne.logger.Warn("could not initialize acme client")
		return nil, err
	}

	// 执行申请证书请求
	obtainResp, err := acmeClient.ObtainCertificate(execCtx.Context(), obtainReq)
	if err != nil {
		ne.logger.Warn("could not obtain certificate")
		return nil, err
	}

	return obtainResp, nil
}

func (ne *bizApplyNodeExecutor) getARIInfoForCertificate(execCtx *NodeExecutionContext, certificate *domain.Certificate) (*certacme.ARIInfo, error) {
	if certificate == nil {
		return nil, fmt.Errorf("the certificate is nil")
	}
	if certificate.ACMEAccountUrl == "" {
		return nil, fmt.Errorf("the certificate has no ACME account URL")
	}

	acmeAcct, err := ne.acmeAccountRepo.GetByCAAndAcctUrl(execCtx.Context(), certificate.CA, certificate.ACMEAccountUrl)
	if err != nil {
		return nil, fmt.Errorf("failed to get ACME account by URL: %w", err)
	}

	acmeClient, err := certacme.NewACMEClientWithAccount(acmeAcct)
	if err != nil {
		return nil, fmt.Errorf("failed to initialize ACME client: %w", err)
	}

	return acmeClient.GetARIInfo(execCtx.Context(), certificate.Certificate)
}

func (ne *bizApplyNodeExecutor) evaluateARI(now time.Time, certificate *domain.Certificate, fetch func() (*certacme.ARIInfo, error)) bool {
	ariInfo, err := fetch()
	if err != nil {
		ne.logger.Warn("could not refresh ARI info", slog.String("certificateId", certificate.Id), slog.Any("error", err))
		return false
	}

	if ariInfo == nil || !ariInfo.Supported {
		return false
	}

	return shouldRenewByARI(ariInfo.WindowStart, ariInfo.WindowEnd, now)
}

func shouldRenewByARI(windowStart, windowEnd, now time.Time) bool {
	if windowStart.IsZero() || windowEnd.IsZero() {
		return false
	}

	renewalInfo := &legocert.RenewalInfo{
		ExtendedRenewalInfo: &acme.ExtendedRenewalInfo{
			RenewalInfo: acme.RenewalInfo{
				SuggestedWindow: acme.Window{
					Start: windowStart,
					End:   windowEnd,
				},
			},
		},
	}
	return renewalInfo.ShouldRenewAt(now, 0) != nil ||
		(!now.Before(windowStart) && !now.After(windowEnd)) ||
		now.After(windowEnd)
}

func (ne *bizApplyNodeExecutor) setOuputsOfResult(execCtx *NodeExecutionContext, execRes *NodeExecutionResult, certificate *domain.Certificate, persistent bool) {
	if certificate != nil {
		key := "certificate"
		value := fmt.Sprintf("%s#%s", domain.CollectionNameCertificate, certificate.Id)
		if persistent {
			execRes.AddOutputWithPersistent(stateIOTypeRef, key, value, stateValTypeString)
		} else {
			execRes.AddOutput(stateIOTypeRef, key, value, stateValTypeString)
		}
	}
}

func (ne *bizApplyNodeExecutor) setVariablesOfResult(execCtx *NodeExecutionContext, execRes *NodeExecutionResult, certificate *domain.Certificate) {
	var vCommonName string
	var vSubjectAltNames string
	var vNotBefore time.Time
	var vNotAfter time.Time
	var vHoursLeft int32
	var vDaysLeft int32
	var vValidity bool

	if certificate != nil {
		vCommonName = strings.Split(certificate.SubjectAltNames, ";")[0]
		vSubjectAltNames = certificate.SubjectAltNames
		vNotBefore = certificate.ValidityNotBefore
		vNotAfter = certificate.ValidityNotAfter
		vHoursLeft = int32(math.Floor(time.Until(certificate.ValidityNotAfter).Hours()))
		vDaysLeft = int32(math.Floor(time.Until(certificate.ValidityNotAfter).Hours() / 24))
		vValidity = certificate.ValidityNotAfter.After(time.Now())
	}

	execRes.AddVariable(stateVarKeyCertificateDomain, vCommonName, stateValTypeString)
	execRes.AddVariable(stateVarKeyCertificateDomains, vSubjectAltNames, stateValTypeString)
	execRes.AddVariable(stateVarKeyCertificateCommonName, vCommonName, stateValTypeString)
	execRes.AddVariable(stateVarKeyCertificateSubjectAltNames, vSubjectAltNames, stateValTypeString)
	execRes.AddVariable(stateVarKeyCertificateNotBefore, vNotBefore, stateValTypeDateTime)
	execRes.AddVariable(stateVarKeyCertificateNotAfter, vNotAfter, stateValTypeDateTime)
	execRes.AddVariable(stateVarKeyCertificateHoursLeft, vHoursLeft, stateValTypeNumber)
	execRes.AddVariable(stateVarKeyCertificateDaysLeft, vDaysLeft, stateValTypeNumber)
	execRes.AddVariable(stateVarKeyCertificateValidity, vValidity, stateValTypeBoolean)
	execRes.AddVariableWithScope(execCtx.Node.Id, stateVarKeyCertificateDomain, vCommonName, stateValTypeString)
	execRes.AddVariableWithScope(execCtx.Node.Id, stateVarKeyCertificateDomains, vSubjectAltNames, stateValTypeString)
	execRes.AddVariableWithScope(execCtx.Node.Id, stateVarKeyCertificateCommonName, vCommonName, stateValTypeString)
	execRes.AddVariableWithScope(execCtx.Node.Id, stateVarKeyCertificateSubjectAltNames, vSubjectAltNames, stateValTypeString)
	execRes.AddVariableWithScope(execCtx.Node.Id, stateVarKeyCertificateNotBefore, vNotBefore, stateValTypeDateTime)
	execRes.AddVariableWithScope(execCtx.Node.Id, stateVarKeyCertificateNotAfter, vNotAfter, stateValTypeDateTime)
	execRes.AddVariableWithScope(execCtx.Node.Id, stateVarKeyCertificateHoursLeft, vHoursLeft, stateValTypeNumber)
	execRes.AddVariableWithScope(execCtx.Node.Id, stateVarKeyCertificateDaysLeft, vDaysLeft, stateValTypeNumber)
	execRes.AddVariableWithScope(execCtx.Node.Id, stateVarKeyCertificateValidity, vValidity, stateValTypeBoolean)
}

func newBizApplyNodeExecutor() NodeExecutor {
	return &bizApplyNodeExecutor{
		nodeExecutor:    nodeExecutor{logger: slog.Default()},
		accessRepo:      repository.NewAccessRepository(),
		acmeAccountRepo: repository.NewACMEAccountRepository(),
		certificateRepo: repository.NewCertificateRepository(),
		wfoutputRepo:    repository.NewWorkflowOutputRepository(),
	}
}
