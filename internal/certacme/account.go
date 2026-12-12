package certacme

import (
	"context"
	"crypto/ecdsa"
	"crypto/elliptic"
	"crypto/rand"
	"fmt"
	"net/mail"
	"strings"

	"github.com/go-acme/lego/v5/acme"
	"github.com/go-acme/lego/v5/lego"
	"github.com/go-acme/lego/v5/registration"
	"golang.org/x/sync/singleflight"

	"github.com/certimate-go/certimate/internal/app"
	"github.com/certimate-go/certimate/internal/domain"
	"github.com/certimate-go/certimate/internal/repository"
	xcert "github.com/certimate-go/certimate/pkg/utils/cert"
)

var registrationSg singleflight.Group

type ACMEAccount = domain.ACMEAccount

type acmeAccountRepository interface {
	GetByCAAndEmail(ctx context.Context, ca, caDirUrl, email string) (*ACMEAccount, error)
	ListByCAAndEmail(ctx context.Context, ca, caDirUrl, email string) ([]*ACMEAccount, error)
	Save(ctx context.Context, acmeAccount *ACMEAccount) (*ACMEAccount, error)
}

type acmeRegistrationClient interface {
	ExternalAccountRequired() bool
	Register(ctx context.Context, eab *eabCredential) (*acme.ExtendedAccount, error)
}

type acmeRegistrationClientFactory func(config *ACMEConfig, account *ACMEAccount) (acmeRegistrationClient, error)

type acmeRegistrationDeps struct {
	accountRepo     acmeAccountRepository
	clientFactory   acmeRegistrationClientFactory
	findEABProvider func(ca domain.CAProviderType) ACMEEABProvider
}

func defaultACMERegistrationDeps() *acmeRegistrationDeps {
	return &acmeRegistrationDeps{
		accountRepo:     repository.NewACMEAccountRepository(),
		clientFactory:   newLegoRegistrationClient,
		findEABProvider: findACMEEABProvider,
	}
}

type legoRegistrationClient struct {
	client      *lego.Client
	eabRequired bool
}

func newLegoRegistrationClient(config *ACMEConfig, account *ACMEAccount) (acmeRegistrationClient, error) {
	legoCfg := lego.NewConfig(account)
	legoCfg.UserAgent = app.AppUserAgent
	legoCfg.CADirURL = config.CADirUrl

	legoClient, err := lego.NewClient(legoCfg)
	if err != nil {
		return nil, err
	}

	return &legoRegistrationClient{
		client:      legoClient,
		eabRequired: legoClient.GetServerMetadata().ExternalAccountRequired,
	}, nil
}

func (c *legoRegistrationClient) ExternalAccountRequired() bool {
	return c.eabRequired
}

func (c *legoRegistrationClient) Register(ctx context.Context, eab *eabCredential) (*acme.ExtendedAccount, error) {
	if eab != nil {
		return c.client.Registration.RegisterWithExternalAccountBinding(ctx, registration.RegisterEABOptions{
			TermsOfServiceAgreed: true,
			Kid:                  eab.Kid,
			HmacEncoded:          eab.HmacKeyEncoded,
		})
	}

	return c.client.Registration.Register(ctx, registration.RegisterOptions{
		TermsOfServiceAgreed: true,
	})
}

func CreateACMEAccount(ctx context.Context, config *ACMEConfig, email string) (*ACMEAccount, error) {
	return acquireACMEAccount(ctx, config, email, defaultACMERegistrationDeps())
}

func CreateACMEAccountWithSingleFlight(ctx context.Context, config *ACMEConfig, email string) (*ACMEAccount, error) {
	return acquireACMEAccount(ctx, config, email, defaultACMERegistrationDeps())
}

func acquireACMEAccount(ctx context.Context, config *ACMEConfig, email string, deps *acmeRegistrationDeps) (*ACMEAccount, error) {
	if config == nil {
		return nil, fmt.Errorf("the acme config is nil")
	}
	if email == "" {
		return nil, fmt.Errorf("the email is empty")
	}

	resultCh := registrationSg.DoChan(acmeAccountSingleflightKey(config, email), func() (any, error) {
		return registerACMEAccount(ctx, deps, config, email)
	})

	select {
	case result := <-resultCh:
		if result.Err != nil {
			return nil, result.Err
		}
		return result.Val.(*ACMEAccount), nil
	case <-ctx.Done():
		return nil, ctx.Err()
	}
}

func registerACMEAccount(ctx context.Context, deps *acmeRegistrationDeps, config *ACMEConfig, email string) (*ACMEAccount, error) {
	if account, err := findReusableACMEAccount(ctx, deps, config, email); err != nil {
		return nil, err
	} else if account != nil {
		return account, nil
	}

	key, err := ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
	if err != nil {
		return nil, err
	}

	keyPEM, err := xcert.ConvertECPrivateKeyToPEM(key, false)
	if err != nil {
		return nil, err
	}

	account := &ACMEAccount{
		CA:               config.CAProvider.String(),
		Email:            email,
		PrivateKey:       keyPEM,
		ACMEDirectoryUrl: config.CADirUrl,
	}

	client, err := deps.clientFactory(config, account)
	if err != nil {
		return nil, err
	}

	var eab *eabCredential
	if client.ExternalAccountRequired() || isEABAlwaysRequired(config.CAProvider) {
		eab, err = resolveEABCredentialsForRegistration(ctx, deps, config, email)
		if err != nil {
			return nil, err
		}
	}

	regres, regerr := client.Register(ctx, eab)
	if regerr != nil {
		return nil, fmt.Errorf("failed to register acme account: %w", regerr)
	}

	account.ACMEAccountUrl = regres.Location
	account.ResourceObject = &regres.Account
	if eab != nil {
		// 仅记录实际用于注册的 EAB
		account.EABKid = eab.Kid
	}

	if _, err := deps.accountRepo.Save(ctx, account); err != nil {
		return nil, fmt.Errorf("failed to save acme account record: %w", err)
	}

	return account, nil
}

// findReusableACMEAccount 查找可复用的 ACME 账户；返回 nil 表示需要注册新账户。
//
//   - 对于大多数 CA，EAB 仅在注册账户时使用一次（部分 CA 的 EAB 只能使用一次），因此始终复用同一 CA、目录地址与邮箱下已有的账户，与 EAB 是否变更无关。
//   - 对于账户绑定 EAB 的 CA（如 AWS ACM ACME 会绑定到 EAB 关联的 IAM 角色），仅复用以当前 EAB KID 注册的账户；
//     EAB 变更后将注册新账户，以使新的 EAB 生效。
func findReusableACMEAccount(ctx context.Context, deps *acmeRegistrationDeps, config *ACMEConfig, email string) (*ACMEAccount, error) {
	if !isACMEAccountBoundToEAB(config.CAProvider) {
		account, err := deps.accountRepo.GetByCAAndEmail(ctx, config.CAProvider.String(), config.CADirUrl, email)
		if err != nil {
			if domain.IsRecordNotFoundError(err) {
				return nil, nil
			}
			return nil, fmt.Errorf("failed to get acme account record: %w", err)
		}

		return account, nil
	}

	accounts, err := deps.accountRepo.ListByCAAndEmail(ctx, config.CAProvider.String(), config.CADirUrl, email)
	if err != nil {
		if domain.IsRecordNotFoundError(err) {
			return nil, nil
		}
		return nil, fmt.Errorf("failed to get acme account records: %w", err)
	}

	return selectEABBoundACMEAccount(accounts, strings.TrimSpace(config.EABKid)), nil
}

// acmeAccountSingleflightKey 返回并发注册 ACME 账户时用于去重的键。
// 对于账户绑定 EAB 的 CA，不同的 EAB 对应不同的账户，因此键中包含 EAB KID。
func acmeAccountSingleflightKey(config *ACMEConfig, email string) string {
	key := fmt.Sprintf("%s|%s|%s", config.CAProvider, config.CADirUrl, email)
	if isACMEAccountBoundToEAB(config.CAProvider) {
		key += "|" + strings.TrimSpace(config.EABKid)
	}
	return key
}

// selectEABBoundACMEAccount 从账户绑定 EAB 的 CA 的同一目录地址与邮箱下的 ACME 账户（按创建时间倒序）中，选择以指定 EAB KID 注册的账户；
// 未指定 EAB KID 时选择最近注册的账户。返回 nil 表示需要注册新账户。
func selectEABBoundACMEAccount(accounts []*ACMEAccount, eabKid string) *ACMEAccount {
	if len(accounts) == 0 {
		return nil
	}

	if eabKid == "" {
		return accounts[0]
	}

	for _, acct := range accounts {
		if acct.EABKid == eabKid {
			return acct
		}
	}

	return nil
}

// isACMEAccountBoundToEAB 判断 CA 提供商的 ACME 账户是否与注册时使用的 EAB 绑定（EAB 变更后需注册新账户）。
// REF: https://docs.aws.amazon.com/acm/latest/userguide/acm-acme-eab.html
func isACMEAccountBoundToEAB(ca domain.CAProviderType) bool {
	return ca == domain.CAProviderTypeAWSACME
}

// isEABAlwaysRequired 判断是否无论 ACME 目录元数据是否声明 externalAccountRequired，都必须携带 EAB 注册账户。
// AWS ACM ACME 端点要求 EAB（账户会绑定到 EAB 关联的 IAM 角色），但未在文档中说明目录元数据是否声明此项。
func isEABAlwaysRequired(ca domain.CAProviderType) bool {
	return ca == domain.CAProviderTypeAWSACME
}

func resolveEABCredentialsForRegistration(ctx context.Context, deps *acmeRegistrationDeps, config *ACMEConfig, email string) (*eabCredential, error) {
	keyId := strings.TrimSpace(config.EABKid)
	hmacEncoded := normalizeEABHmacKeyEncoded(config.EABHmacKey)

	if keyId != "" && hmacEncoded != "" {
		return &eabCredential{Kid: keyId, HmacKeyEncoded: hmacEncoded}, nil
	}

	if keyId == "" && hmacEncoded == "" {
		provider := deps.findEABProvider(config.CAProvider)
		if provider == nil {
			return nil, fmt.Errorf("missing or invalid eab kid")
		}

		acquireEmail, err := normalizeEABAcquireEmail(email)
		if err != nil {
			return nil, err
		}

		credential, err := provider.AcquireEAB(ctx, acquireEmail)
		if err != nil {
			return nil, err
		}

		if provider.Reusable() {
			config.EABKid = credential.Kid
			config.EABHmacKey = credential.HmacKeyEncoded
		}
		return credential, nil
	}

	if keyId == "" {
		return nil, fmt.Errorf("missing or invalid eab kid")
	}

	return nil, fmt.Errorf("missing or invalid eab hmac key")
}

func normalizeEABAcquireEmail(email string) (string, error) {
	trimmed := strings.TrimSpace(email)
	if trimmed == "" {
		return "", fmt.Errorf("the registration email is empty")
	}

	parsed, err := mail.ParseAddress(trimmed)
	if err != nil || parsed.Address != trimmed {
		return "", fmt.Errorf("the registration email is invalid")
	}

	return trimmed, nil
}
