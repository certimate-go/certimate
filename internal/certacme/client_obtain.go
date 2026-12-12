package certacme

import (
	"context"
	"crypto"
	"errors"
	"fmt"
	"log/slog"
	"math/rand/v2"
	"net/http"
	"os"
	"slices"
	"strconv"
	"strings"
	"time"

	"github.com/go-acme/lego/v5/acme"
	"github.com/go-acme/lego/v5/certcrypto"
	"github.com/go-acme/lego/v5/certificate"
	"github.com/go-acme/lego/v5/challenge/dns01"
	"github.com/go-acme/lego/v5/challenge/http01"
	"github.com/go-acme/lego/v5/log"
	"github.com/samber/lo"

	"github.com/certimate-go/certimate/internal/certacme/certifiers"
	"github.com/certimate-go/certimate/internal/domain"
	xcert "github.com/certimate-go/certimate/pkg/utils/cert"
)

type ObtainCertificateRequest struct {
	DomainOrIPs       []string
	PrivateKeyType    certcrypto.KeyType
	PrivateKeyPEM     string
	ValidityNotBefore time.Time
	ValidityNotAfter  time.Time
	NoCommonName      bool

	// 提供商相关
	ChallengeType          string
	Provider               domain.ACMEChallengeProviderType
	ProviderAccessConfig   map[string]any
	ProviderExtendedConfig map[string]any

	// 解析相关
	DisableFollowCNAME bool
	Nameservers        []string

	// DNS-01 质询相关
	DnsPropagationWait    int
	DnsPropagationTimeout int
	DnsTTL                int

	// HTTP-01 质询相关
	HttpDelayWait int

	// ACME 相关
	PreferredChain string
	ACMEProfile    string

	// ARI 相关
	ARIReplacesAccountUrl string
	ARIReplacesCertId     string
}

type ObtainCertificateResponse struct {
	CAProvider           domain.CAProviderType
	CSR                  string
	FullChainCertificate string
	IssuerCertificate    string
	PrivateKey           string
	ACMEAccountUrl       string
	ACMECertificateUrl   string
	ARIReplaced          bool
}

const (
	ChallengeTypeDNS01  = "dns-01"
	ChallengeTypeHTTP01 = "http-01"
	// ChallengeTypeNone 表示不执行任何质询，仅适用于由 CA 预先验证标识符的场景（如 AWS ACM ACME 的域名预验证）。
	// lego 会跳过状态为 valid 的授权，因此无需注册任何 solver。
	ChallengeTypeNone = "none"
)

func (c *ACMEClient) ObtainCertificate(ctx context.Context, request *ObtainCertificateRequest) (*ObtainCertificateResponse, error) {
	if request == nil {
		return nil, fmt.Errorf("the request is nil")
	}

	os.Setenv("LEGO_DISABLE_CNAME_SUPPORT", strconv.FormatBool(request.DisableFollowCNAME))

	if err := c.setupChallengeSolver(request); err != nil {
		return nil, err
	}

	var privkey crypto.Signer
	if request.PrivateKeyPEM != "" {
		pk, err := certcrypto.ParsePEMPrivateKey([]byte(request.PrivateKeyPEM))
		if err != nil {
			return nil, fmt.Errorf("failed to parse private key: %w", err)
		}

		privkey = pk
	}

	req := certificate.ObtainRequest{
		Domains:          request.DomainOrIPs,
		KeyType:          request.PrivateKeyType,
		PrivateKey:       privkey,
		Bundle:           true,
		EnableCommonName: !request.NoCommonName,
		PreferredChain:   request.PreferredChain,
		Profile:          request.ACMEProfile,
		NotBefore:        request.ValidityNotBefore,
		NotAfter:         request.ValidityNotAfter,
		ReplacesCertID:   lo.If(request.ARIReplacesAccountUrl == c.account.ACMEAccountUrl, request.ARIReplacesCertId).Else(""),
	}
	resp, err := c.obtainWithRetry(ctx, req)
	if err != nil {
		ariErr := &acme.AlreadyReplacedError{}
		if !errors.As(err, &ariErr) {
			return nil, explainObtainError(domain.CAProviderType(c.account.CA), request.ChallengeType, err)
		}

		log.Warn("the certificate has already been replaced, try to obtain again without ARI ...")

		// reset ARI and retry if failure
		req.ReplacesCertID = ""
		resp, err = c.obtainWithRetry(ctx, req)
		if err != nil {
			return nil, explainObtainError(domain.CAProviderType(c.account.CA), request.ChallengeType, err)
		}
	}

	// lego 自 v5 起返回的私钥 PEM 内容使用 PKCS#8 格式编码，
	// 这里转换为 PKCS#1 或 SEC1 格式编码，以满足更好的兼容性。
	privkeyPEM := strings.TrimSpace(string(resp.PrivateKey))
	if t1, err := xcert.ParsePrivateKeyFromPEM(privkeyPEM); err == nil {
		if t2, err := xcert.ConvertPrivateKeyToPEM(t1, false); err == nil {
			privkeyPEM = t2
		}
	}

	return &ObtainCertificateResponse{
		CAProvider:           domain.CAProviderType(c.account.CA),
		CSR:                  strings.TrimSpace(string(resp.CSR)),
		FullChainCertificate: strings.TrimSpace(string(resp.Certificate)),
		IssuerCertificate:    strings.TrimSpace(string(resp.IssuerCertificate)),
		PrivateKey:           privkeyPEM,
		ACMEAccountUrl:       c.account.ACMEAccountUrl,
		ACMECertificateUrl:   resp.CertURL,
		ARIReplaced:          req.ReplacesCertID != "",
	}, nil
}

func (c *ACMEClient) setupChallengeSolver(request *ObtainCertificateRequest) error {
	switch strings.ToLower(request.ChallengeType) {
	case ChallengeTypeDNS01:
		{
			providerFactory, err := certifiers.ACMEDns01Registries.Get(domain.ACMEDns01ProviderType(request.Provider))
			if err != nil {
				return err
			}

			provider, err := providerFactory(&certifiers.ProviderFactoryOptions{
				ProviderAccessConfig:   request.ProviderAccessConfig,
				ProviderExtendedConfig: request.ProviderExtendedConfig,
				DnsPropagationTimeout:  request.DnsPropagationTimeout,
				DnsTTL:                 request.DnsTTL,
			})
			if err != nil {
				return fmt.Errorf("failed to initialize dns-01 provider '%s': %w", request.Provider, err)
			}

			opts := &dns01.Options{}
			opts.RecursiveNameservers = request.Nameservers
			dns01.SetDefaultClient(dns01.NewClient(opts))
			c.client.Challenge.SetDNS01Provider(provider,
				dns01.CondOptions(
					request.DnsPropagationWait > 0,
					dns01.PropagationWait(time.Duration(request.DnsPropagationWait)*time.Second, true),
				),
				dns01.CondOptions(
					len(request.Nameservers) > 0 || request.DnsPropagationWait > 0,
					dns01.DisableAuthoritativeNssPropagationRequirement(),
				),
			)
		}

	case ChallengeTypeHTTP01:
		{
			providerFactory, err := certifiers.ACMEHttp01Registries.Get(domain.ACMEHttp01ProviderType(request.Provider))
			if err != nil {
				return err
			}

			provider, err := providerFactory(&certifiers.ProviderFactoryOptions{
				ProviderAccessConfig:   request.ProviderAccessConfig,
				ProviderExtendedConfig: request.ProviderExtendedConfig,
			})
			if err != nil {
				return fmt.Errorf("failed to initialize http-01 provider '%s': %w", request.Provider, err)
			}

			c.client.Challenge.SetHTTP01Provider(provider,
				http01.SetDelay(time.Duration(request.HttpDelayWait)*time.Second),
			)
		}

	case ChallengeTypeNone:
		{
			// 由 CA 预先验证标识符，不注册任何 solver。
			// lego 在求解前会跳过状态为 valid 的授权；若仍存在 pending 的授权，将以 "could not determine solvers" 失败。
			c.client.Challenge.ResetSolvers()
		}

	default:
		return fmt.Errorf("unsupported challenge type: '%s'", request.ChallengeType)
	}

	return nil
}

// 声明为变量以便测试时缩短等待时间。
var (
	rateLimitedMaxRetries = 3
	rateLimitedMinWait    = 5 * time.Second
	rateLimitedMaxWait    = 60 * time.Second
)

// obtainWithRetry 在 CA 返回限流错误时进行有限次数的重试。
// 目前仅对 AWS ACM ACME 启用：其 FinalizeOrder 接口的速率配额很低（每账户每区域 0.2 rps），同时运行的工作流容易触发限流。
func (c *ACMEClient) obtainWithRetry(ctx context.Context, req certificate.ObtainRequest) (*certificate.Resource, error) {
	retryable := domain.CAProviderType(c.account.CA) == domain.CAProviderTypeAWSACME

	for attempt := 0; ; attempt++ {
		c.finalizeTracker.Reset()

		resp, err := c.client.Certificate.Obtain(ctx, req)
		if err == nil || !retryable || attempt >= rateLimitedMaxRetries {
			return resp, err
		}

		// 重试会创建新订单并再次 finalize。
		// 若本次尝试中 CA 已接受过 finalize 请求（之后在轮询订单或下载证书时才被限流），则不能重试，否则会重复签发证书。
		if !c.finalizeTracker.Active() || c.finalizeTracker.FinalizeAccepted() {
			return resp, err
		}

		wait, ok := getRateLimitedRetryWait(err, attempt)
		if !ok {
			return resp, err
		}

		log.Warn("the CA rate limit is exceeded, try to obtain again later ...", slog.Duration("wait", wait), slog.Int("attempt", attempt+1))

		select {
		case <-ctx.Done():
			return nil, ctx.Err()
		case <-time.After(wait):
		}
	}
}

func getRateLimitedRetryWait(err error, attempt int) (time.Duration, bool) {
	var wait time.Duration

	rlErr := &acme.RateLimitedError{}
	pdErr := &acme.ProblemDetails{}
	if errors.As(err, &rlErr) {
		wait = rlErr.RetryAfter
	} else if errors.As(err, &pdErr) && (pdErr.HTTPStatus == http.StatusTooManyRequests || pdErr.Type == acme.RateLimitedErrorType) {
		wait = 0
	} else {
		return 0, false
	}

	// 退避等待：至少 rateLimitedMinWait，随重试次数递增，并附加随机抖动以错开并发请求
	backoff := rateLimitedMinWait * time.Duration(attempt+1)
	wait = max(wait, backoff) + rand.N(rateLimitedMinWait)
	return min(wait, rateLimitedMaxWait), true
}

// lego 在找不到可用 solver 时返回的错误信息（非导出的哨兵错误，只能按字符串匹配）。
const legoErrMsgNoSolvers = "could not determine solvers"

// explainObtainError 为常见的签发失败原因附加可读的提示信息。
// 注意：多进程模式下错误会以字符串形式跨进程传递，因此提示必须在这里附加。
func explainObtainError(ca domain.CAProviderType, challengeType string, err error) error {
	if err == nil {
		return nil
	}

	hints := make([]string, 0)

	if strings.Contains(err.Error(), legoErrMsgNoSolvers) && strings.EqualFold(challengeType, ChallengeTypeNone) {
		if ca == domain.CAProviderTypeAWSACME {
			hints = append(hints, awsACMEHintDomainValidation)
		} else {
			hints = append(hints, "the CA still requires validation for the identifier(s) above, but the challenge type 'none' only works for identifiers pre-validated by the CA")
		}
	}

	pdErr := &acme.ProblemDetails{}
	if ca == domain.CAProviderTypeAWSACME && errors.As(err, &pdErr) {
		switch pdErr.Type {
		case acme.RejectedIdentifierErrorType, acme.UnauthorizedErrorType:
			hints = append(hints, awsACMEHintDomainValidation, awsACMEHintIAM, awsACMEHintKeyAlgorithm)
		case acme.DNSErrorType:
			hints = append(hints, "the CNAME record of the ACME domain validation is missing or incorrect; AWS Certificate Manager rechecks it at issuance time, so keep it in your DNS")
		case acme.BadCSRErrorType:
			hints = append(hints, awsACMEHintKeyAlgorithm)
		}
	}

	if len(hints) == 0 {
		return err
	}

	return fmt.Errorf("%w (hint: %s)", err, strings.Join(slices.Compact(hints), "; "))
}

const (
	awsACMEHintDomainValidation = "AWS Certificate Manager only issues certificates for names covered by an ACME domain validation in 'VALID' status whose scope allows them (ExactDomain for example.com, Subdomains for sub.example.com, Wildcards for *.example.com)"
	awsACMEHintIAM              = "or the IAM role bound to the EAB lacks 'acm:RequestCertificate' (and 'acm:AddTagsToCertificate' if the endpoint sets certificate tags)"
	awsACMEHintKeyAlgorithm     = "or the key algorithm is not one of the certificate key types allowed by the ACME endpoint (see 'AllowedKeyAlgorithms' of the endpoint in AWS Certificate Manager)"
)
