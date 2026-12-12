package certacme

import (
	"context"
	"fmt"
	"testing"

	"github.com/go-acme/lego/v5/acme"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/certimate-go/certimate/internal/domain"
)

// fakeACMEAccountRepository 以内存切片模拟账户仓储，records 按插入顺序（即创建时间正序）存放。
type fakeACMEAccountRepository struct {
	records []*ACMEAccount
	saved   []*ACMEAccount
}

// GetByCAAndEmail 与真实仓储一致：返回首个匹配的账户（未排序，实际为最早插入的记录），不存在时返回 ErrRecordNotFound。
func (r *fakeACMEAccountRepository) GetByCAAndEmail(_ context.Context, ca, caDirUrl, email string) (*ACMEAccount, error) {
	for _, acct := range r.records {
		if acct.CA == ca && acct.ACMEDirectoryUrl == caDirUrl && acct.Email == email {
			return acct, nil
		}
	}
	return nil, domain.ErrRecordNotFound
}

func (r *fakeACMEAccountRepository) ListByCAAndEmail(_ context.Context, ca, caDirUrl, email string) ([]*ACMEAccount, error) {
	accounts := make([]*ACMEAccount, 0)
	for i := len(r.records) - 1; i >= 0; i-- {
		acct := r.records[i]
		if acct.CA == ca && acct.ACMEDirectoryUrl == caDirUrl && acct.Email == email {
			accounts = append(accounts, acct)
		}
	}
	return accounts, nil
}

func (r *fakeACMEAccountRepository) Save(_ context.Context, account *ACMEAccount) (*ACMEAccount, error) {
	r.saved = append(r.saved, account)
	if account.Id == "" {
		account.Id = fmt.Sprintf("acct%d", len(r.records)+1)
		r.records = append(r.records, account)
	}
	return account, nil
}

type fakeACMERegistrationClient struct {
	eabRequired bool
	registered  bool
	eab         *eabCredential
}

func (c *fakeACMERegistrationClient) ExternalAccountRequired() bool {
	return c.eabRequired
}

func (c *fakeACMERegistrationClient) Register(_ context.Context, eab *eabCredential) (*acme.ExtendedAccount, error) {
	c.registered = true
	c.eab = eab
	return &acme.ExtendedAccount{Location: "https://example.com/acct/1"}, nil
}

func newFakeACMERegistrationDeps(client *fakeACMERegistrationClient) *acmeRegistrationDeps {
	return newFakeACMERegistrationDepsWithRepo(client, &fakeACMEAccountRepository{})
}

func newFakeACMERegistrationDepsWithRepo(client *fakeACMERegistrationClient, repo *fakeACMEAccountRepository) *acmeRegistrationDeps {
	return &acmeRegistrationDeps{
		accountRepo: repo,
		clientFactory: func(_ *ACMEConfig, _ *ACMEAccount) (acmeRegistrationClient, error) {
			return client, nil
		},
		findEABProvider: findACMEEABProvider,
	}
}

func TestRegisterACMEAccount_EABRequirement(t *testing.T) {
	testCases := []struct {
		name        string
		config      *ACMEConfig
		eabRequired bool
		expectEAB   bool
		expectedErr string
	}{
		{
			name:        "awsacme sends eab even if the directory does not require it",
			config:      &ACMEConfig{CAProvider: domain.CAProviderTypeAWSACME, CADirUrl: "https://aws.example/dir", EABKid: "kid", EABHmacKey: "aG1hYw=="},
			eabRequired: false,
			expectEAB:   true,
		},
		{
			name:        "awsacme without eab",
			config:      &ACMEConfig{CAProvider: domain.CAProviderTypeAWSACME, CADirUrl: "https://aws.example/dir"},
			eabRequired: false,
			expectedErr: "missing or invalid eab kid",
		},
		{
			name:        "acmeca does not send eab unless required",
			config:      &ACMEConfig{CAProvider: domain.CAProviderTypeACMECA, CADirUrl: "https://ca.example/dir", EABKid: "kid", EABHmacKey: "hmac"},
			eabRequired: false,
			expectEAB:   false,
		},
		{
			name:        "acmeca sends eab when required",
			config:      &ACMEConfig{CAProvider: domain.CAProviderTypeACMECA, CADirUrl: "https://ca.example/dir", EABKid: "kid", EABHmacKey: "hmac"},
			eabRequired: true,
			expectEAB:   true,
		},
	}

	for _, tc := range testCases {
		t.Run(tc.name, func(t *testing.T) {
			client := &fakeACMERegistrationClient{eabRequired: tc.eabRequired}

			account, err := registerACMEAccount(context.Background(), newFakeACMERegistrationDeps(client), tc.config, "test@example.com")
			if tc.expectedErr != "" {
				require.Error(t, err)
				assert.Contains(t, err.Error(), tc.expectedErr)
				assert.False(t, client.registered)
				return
			}

			require.NoError(t, err)
			assert.True(t, client.registered)
			assert.Equal(t, tc.config.CAProvider.String(), account.CA)
			if tc.expectEAB {
				require.NotNil(t, client.eab)
				assert.Equal(t, tc.config.EABKid, client.eab.Kid)
				assert.Equal(t, normalizeEABHmacKeyEncoded(tc.config.EABHmacKey), client.eab.HmacKeyEncoded)
			} else {
				assert.Nil(t, client.eab)
			}
		})
	}
}

func TestSelectEABBoundACMEAccount(t *testing.T) {
	legacy := &ACMEAccount{ACMEAccountUrl: "legacy"}
	withA := &ACMEAccount{ACMEAccountUrl: "a", EABKid: "kid-a"}
	withB := &ACMEAccount{ACMEAccountUrl: "b", EABKid: "kid-b"}

	testCases := []struct {
		name     string
		accounts []*ACMEAccount // 按创建时间倒序
		eabKid   string
		expected *ACMEAccount
	}{
		{name: "no accounts", accounts: nil, eabKid: "kid-a", expected: nil},
		{name: "without eab kid uses the newest", accounts: []*ACMEAccount{withB, withA}, eabKid: "", expected: withB},
		{name: "matching eab kid", accounts: []*ACMEAccount{withB, withA}, eabKid: "kid-a", expected: withA},
		{name: "changed eab kid registers a new account", accounts: []*ACMEAccount{withB, withA}, eabKid: "kid-c", expected: nil},
		{name: "account without eab kid is not reused for a configured kid", accounts: []*ACMEAccount{legacy}, eabKid: "kid-a", expected: nil},
	}

	for _, tc := range testCases {
		t.Run(tc.name, func(t *testing.T) {
			assert.Same(t, tc.expected, selectEABBoundACMEAccount(tc.accounts, tc.eabKid))
		})
	}
}

func TestACMEAccountSingleflightKey(t *testing.T) {
	gtsA := acmeAccountSingleflightKey(&ACMEConfig{CAProvider: domain.CAProviderTypeGoogleTrustServices, CADirUrl: "d", EABKid: "kid-a"}, "e")
	gtsB := acmeAccountSingleflightKey(&ACMEConfig{CAProvider: domain.CAProviderTypeGoogleTrustServices, CADirUrl: "d", EABKid: "kid-b"}, "e")
	assert.Equal(t, gtsA, gtsB, "accounts of CAs not bound to the eab are shared, so concurrent registrations must be deduplicated regardless of the eab")

	awsA := acmeAccountSingleflightKey(&ACMEConfig{CAProvider: domain.CAProviderTypeAWSACME, CADirUrl: "d", EABKid: "kid-a"}, "e")
	awsA2 := acmeAccountSingleflightKey(&ACMEConfig{CAProvider: domain.CAProviderTypeAWSACME, CADirUrl: "d", EABKid: " kid-a "}, "e")
	awsB := acmeAccountSingleflightKey(&ACMEConfig{CAProvider: domain.CAProviderTypeAWSACME, CADirUrl: "d", EABKid: "kid-b"}, "e")
	assert.Equal(t, awsA, awsA2)
	assert.NotEqual(t, awsA, awsB)
}

func TestRegisterACMEAccount_ReusesOrRegistersByEABKid(t *testing.T) {
	const dirUrl = "https://acm-acme-enroll.us-east-1.api.aws/x/directory"
	const email = "test@example.com"
	newConfig := func(ca domain.CAProviderType, kid string) *ACMEConfig {
		return &ACMEConfig{CAProvider: ca, CADirUrl: dirUrl, EABKid: kid, EABHmacKey: "aG1hYw"}
	}
	register := func(t *testing.T, repo *fakeACMEAccountRepository, config *ACMEConfig) (*ACMEAccount, *fakeACMERegistrationClient) {
		t.Helper()
		client := &fakeACMERegistrationClient{eabRequired: true}
		acct, err := registerACMEAccount(context.Background(), newFakeACMERegistrationDepsWithRepo(client, repo), config, email)
		require.NoError(t, err)
		return acct, client
	}

	t.Run("awsacme: same eab reuses the account, changed eab registers a new one", func(t *testing.T) {
		repo := &fakeACMEAccountRepository{}

		acct1, client1 := register(t, repo, newConfig(domain.CAProviderTypeAWSACME, "kid-a"))
		assert.True(t, client1.registered)
		assert.Equal(t, "kid-a", acct1.EABKid)

		acct2, client2 := register(t, repo, newConfig(domain.CAProviderTypeAWSACME, " kid-a "))
		assert.False(t, client2.registered, "the account registered with the same eab must be reused")
		assert.Same(t, acct1, acct2)

		acct3, client3 := register(t, repo, newConfig(domain.CAProviderTypeAWSACME, "kid-b"))
		assert.True(t, client3.registered, "a changed eab must register a new account")
		assert.Equal(t, "kid-b", client3.eab.Kid)
		assert.Equal(t, "kid-b", acct3.EABKid)
		assert.NotSame(t, acct1, acct3)

		// 切换回先前的 EAB 时复用对应的账户
		acct4, client4 := register(t, repo, newConfig(domain.CAProviderTypeAWSACME, "kid-a"))
		assert.False(t, client4.registered)
		assert.Same(t, acct1, acct4)
	})

	t.Run("other CAs: a rotated eab keeps reusing the existing account", func(t *testing.T) {
		// 如 Google Trust Services 的 EAB 只能使用一次，若因 EAB 变更而重新注册，将使用已被消耗或已过期的 EAB
		repo := &fakeACMEAccountRepository{}

		acct1, client1 := register(t, repo, newConfig(domain.CAProviderTypeGoogleTrustServices, "kid-a"))
		assert.True(t, client1.registered)

		acct2, client2 := register(t, repo, newConfig(domain.CAProviderTypeGoogleTrustServices, "kid-b"))
		assert.False(t, client2.registered)
		assert.Same(t, acct1, acct2)
		assert.Len(t, repo.records, 1)
	})

	t.Run("other CAs: duplicate rows keep the previous lookup (first record)", func(t *testing.T) {
		older := &ACMEAccount{Meta: domain.Meta{Id: "older"}, CA: domain.CAProviderTypeLetsEncrypt.String(), ACMEDirectoryUrl: dirUrl, Email: email, ACMEAccountUrl: "older-url"}
		newer := &ACMEAccount{Meta: domain.Meta{Id: "newer"}, CA: domain.CAProviderTypeLetsEncrypt.String(), ACMEDirectoryUrl: dirUrl, Email: email, ACMEAccountUrl: "newer-url"}
		repo := &fakeACMEAccountRepository{records: []*ACMEAccount{older, newer}}

		acct, client := register(t, repo, &ACMEConfig{CAProvider: domain.CAProviderTypeLetsEncrypt, CADirUrl: dirUrl})
		assert.False(t, client.registered)
		assert.Same(t, older, acct)
	})

	t.Run("other CAs: legacy account is reused without modification", func(t *testing.T) {
		legacy := &ACMEAccount{Meta: domain.Meta{Id: "legacy"}, CA: domain.CAProviderTypeZeroSSL.String(), ACMEDirectoryUrl: dirUrl, Email: email, ACMEAccountUrl: "legacy-url"}
		repo := &fakeACMEAccountRepository{records: []*ACMEAccount{legacy}}

		acct, client := register(t, repo, newConfig(domain.CAProviderTypeZeroSSL, "kid-a"))
		assert.False(t, client.registered)
		assert.Same(t, legacy, acct)
		assert.Empty(t, acct.EABKid)
		assert.Empty(t, repo.saved)
	})

	t.Run("eab acquired automatically is recorded", func(t *testing.T) {
		repo := &fakeACMEAccountRepository{}
		deps := newFakeACMERegistrationDepsWithRepo(&fakeACMERegistrationClient{eabRequired: true}, repo)
		deps.findEABProvider = func(domain.CAProviderType) ACMEEABProvider {
			return fakeACMEEABProvider{kid: "auto-kid", hmac: "aG1hYw"}
		}

		acct, err := registerACMEAccount(context.Background(), deps, &ACMEConfig{CAProvider: domain.CAProviderTypeZeroSSL, CADirUrl: dirUrl}, email)
		require.NoError(t, err)
		assert.Equal(t, "auto-kid", acct.EABKid)
	})

	t.Run("kid is not recorded when no eab is sent", func(t *testing.T) {
		repo := &fakeACMEAccountRepository{}
		client := &fakeACMERegistrationClient{eabRequired: false}
		acct, err := registerACMEAccount(context.Background(), newFakeACMERegistrationDepsWithRepo(client, repo), newConfig(domain.CAProviderTypeACMECA, "kid-a"), email)
		require.NoError(t, err)
		assert.True(t, client.registered)
		assert.Nil(t, client.eab)
		assert.Empty(t, acct.EABKid)
	})
}

type fakeACMEEABProvider struct {
	kid  string
	hmac string
}

func (p fakeACMEEABProvider) AcquireEAB(_ context.Context, _ string) (*eabCredential, error) {
	return &eabCredential{Kid: p.kid, HmacKeyEncoded: p.hmac}, nil
}

func (p fakeACMEEABProvider) Reusable() bool {
	return true
}
