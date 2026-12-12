package certacme

import (
	"fmt"
	"net"
	"slices"
	"strings"
	"time"

	"github.com/go-acme/lego/v5/lego"

	"github.com/certimate-go/certimate/internal/domain"
)

// AWS ACM ACME 端点支持的私钥算法（端点的 AllowedKeyAlgorithms 仅可设置为 RSA_2048、EC_secp384r1）。
// 注意：自 2027-01-06 起 ACM ACME 拒绝所有 ECDSA P-256 证书请求（含续期），因此不支持 EC256。
// REF: https://docs.aws.amazon.com/acm/latest/userguide/acm-acme-endpoints.html
// REF: https://docs.aws.amazon.com/acm/latest/userguide/acm-acme.html
var awsACMEAllowedKeyAlgorithms = []domain.CertificateKeyAlgorithmType{
	domain.CertificateKeyAlgorithmTypeEC384, // 推荐
	domain.CertificateKeyAlgorithmTypeRSA2048,
}

// AWS ACM ACME 签发证书可能需要约 2 分钟，AWS 建议客户端超时时间不少于 120 秒。
// REF: https://docs.aws.amazon.com/acm/latest/userguide/acm-acme-issuance.html
const awsACMEMinCertifierTimeout = 180 * time.Second

// AWS ACM ACME 签发的证书有效期固定为 45 天。
// REF: https://docs.aws.amazon.com/acm/latest/userguide/acm-acme.html
const awsACMECertificateLifetimeDays = 45

// GetCAProviderCertificateLifetimeDays 返回 CA 提供商签发证书的固定有效期天数；未知或不固定时返回 0。
func GetCAProviderCertificateLifetimeDays(ca domain.CAProviderType) int {
	switch ca {
	case domain.CAProviderTypeAWSACME:
		return awsACMECertificateLifetimeDays
	}

	return 0
}

// IsKeyAlgorithmAllowedByCAProvider 判断 CA 提供商是否支持指定的私钥算法；无已知限制时返回 true。
func IsKeyAlgorithmAllowedByCAProvider(ca domain.CAProviderType, keyAlgorithm domain.CertificateKeyAlgorithmType) bool {
	switch ca {
	case domain.CAProviderTypeAWSACME:
		return slices.Contains(awsACMEAllowedKeyAlgorithms, keyAlgorithm)
	}

	return true
}

// ApplyCAProviderPolicy 根据 CA 提供商的限制，校验并修正证书申请请求及 lego 证书配置。
// 返回值 notices 为需要记录到日志中的调整说明；若请求无法被该 CA 满足，则返回错误。
//
// 此函数需在 CA 提供商解析完成（含使用全局默认 CA 的情况）之后调用。
func ApplyCAProviderPolicy(
	ca domain.CAProviderType,
	keyAlgorithm domain.CertificateKeyAlgorithmType,
	request *ObtainCertificateRequest,
	certifierConfig *lego.CertificateConfig,
) (notices []string, err error) {
	if request == nil {
		return nil, fmt.Errorf("the request is nil")
	}

	switch ca {
	case domain.CAProviderTypeAWSACME:
		return applyCAProviderPolicyForAWSACME(keyAlgorithm, request, certifierConfig)
	}

	return nil, nil
}

func applyCAProviderPolicyForAWSACME(
	keyAlgorithm domain.CertificateKeyAlgorithmType,
	request *ObtainCertificateRequest,
	certifierConfig *lego.CertificateConfig,
) (notices []string, err error) {
	// 私钥算法（同时覆盖复用私钥、自定义私钥的情况）
	if !IsKeyAlgorithmAllowedByCAProvider(domain.CAProviderTypeAWSACME, keyAlgorithm) {
		supported := make([]string, 0, len(awsACMEAllowedKeyAlgorithms))
		for _, alg := range awsACMEAllowedKeyAlgorithms {
			supported = append(supported, alg.String())
		}
		return nil, fmt.Errorf("the CA provider '%s' does not support key algorithm '%s' (supported: %s)", domain.CAProviderTypeAWSACME, keyAlgorithm, strings.Join(supported, ", "))
	}

	// 仅支持域名，不支持 IP 地址
	domainOrIPs := make([]string, 0, len(request.DomainOrIPs))
	for _, identifier := range request.DomainOrIPs {
		if net.ParseIP(identifier) != nil {
			return nil, fmt.Errorf("the CA provider '%s' does not support IP address certificates", domain.CAProviderTypeAWSACME)
		}

		// lego 比较订单标识符时区分大小写，这里统一转为小写以避免服务端规范化后比较失败
		domainOrIPs = append(domainOrIPs, strings.ToLower(identifier))
	}
	request.DomainOrIPs = domainOrIPs

	// 域名由 ACM 中的 ACME 域名验证预先批准，签发时不存在任何质询
	if !strings.EqualFold(request.ChallengeType, ChallengeTypeNone) {
		notices = append(notices, fmt.Sprintf("the challenge type '%s' is not used by the CA provider '%s', it has been changed to '%s'", request.ChallengeType, domain.CAProviderTypeAWSACME, ChallengeTypeNone))
		request.ChallengeType = ChallengeTypeNone
	}
	request.Provider = ""
	request.ProviderAccessConfig = nil
	request.ProviderExtendedConfig = nil

	// 证书有效期固定为 45 天，不支持自定义
	if !request.ValidityNotBefore.IsZero() || !request.ValidityNotAfter.IsZero() {
		notices = append(notices, fmt.Sprintf("the CA provider '%s' does not support custom validity lifetime, it has been ignored", domain.CAProviderTypeAWSACME))
		request.ValidityNotBefore = time.Time{}
		request.ValidityNotAfter = time.Time{}
	}

	// 不支持 ACME Profiles
	if request.ACMEProfile != "" {
		notices = append(notices, fmt.Sprintf("the CA provider '%s' does not support ACME profiles, '%s' has been ignored", domain.CAProviderTypeAWSACME, request.ACMEProfile))
		request.ACMEProfile = ""
	}

	// 不支持 ARI，避免旧证书被误标记为已续期
	request.ARIReplacesAccountUrl = ""
	request.ARIReplacesCertId = ""

	if certifierConfig != nil && certifierConfig.Timeout < awsACMEMinCertifierTimeout {
		notices = append(notices, fmt.Sprintf("the certificate obtaining timeout has been raised to %s for the CA provider '%s'", awsACMEMinCertifierTimeout, domain.CAProviderTypeAWSACME))
		certifierConfig.Timeout = awsACMEMinCertifierTimeout
	}

	return notices, nil
}
