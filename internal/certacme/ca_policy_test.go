package certacme

import (
	"slices"
	"testing"
	"time"

	"github.com/go-acme/lego/v5/lego"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/certimate-go/certimate/internal/domain"
)

func TestApplyCAProviderPolicy_OtherCAUnchanged(t *testing.T) {
	notAfter := time.Now().Add(24 * time.Hour)
	request := &ObtainCertificateRequest{
		DomainOrIPs:           []string{"Example.com", "1.2.3.4"},
		ChallengeType:         ChallengeTypeDNS01,
		Provider:              "cloudflare",
		ValidityNotAfter:      notAfter,
		ACMEProfile:           "shortlived",
		ARIReplacesAccountUrl: "https://example.com/acct/1",
		ARIReplacesCertId:     "cert-id",
	}
	expected := *request
	expected.DomainOrIPs = slices.Clone(request.DomainOrIPs) // 深拷贝，以便检测对原切片的原地修改
	certifierConfig := &lego.CertificateConfig{Timeout: 30 * time.Second}

	notices, err := ApplyCAProviderPolicy(domain.CAProviderTypeLetsEncrypt, domain.CertificateKeyAlgorithmTypeRSA4096, request, certifierConfig)
	require.NoError(t, err)
	assert.Empty(t, notices)
	assert.Equal(t, expected, *request)
	assert.Equal(t, 30*time.Second, certifierConfig.Timeout)
}

func TestApplyCAProviderPolicy_AWSACME(t *testing.T) {
	newRequest := func() *ObtainCertificateRequest {
		return &ObtainCertificateRequest{
			DomainOrIPs:            []string{"Example.com", "*.example.com"},
			ChallengeType:          ChallengeTypeDNS01,
			Provider:               "cloudflare",
			ProviderAccessConfig:   map[string]any{"dnsApiToken": "x"},
			ProviderExtendedConfig: map[string]any{"foo": "bar"},
			ValidityNotBefore:      time.Now(),
			ValidityNotAfter:       time.Now().Add(24 * time.Hour),
			ACMEProfile:            "shortlived",
			ARIReplacesAccountUrl:  "https://example.com/acct/1",
			ARIReplacesCertId:      "cert-id",
		}
	}

	t.Run("normalizes request", func(t *testing.T) {
		request := newRequest()
		certifierConfig := &lego.CertificateConfig{Timeout: 30 * time.Second}

		notices, err := ApplyCAProviderPolicy(domain.CAProviderTypeAWSACME, domain.CertificateKeyAlgorithmTypeEC384, request, certifierConfig)
		require.NoError(t, err)
		assert.Len(t, notices, 4) // challenge type, validity, profile, timeout

		assert.Equal(t, []string{"example.com", "*.example.com"}, request.DomainOrIPs)
		assert.Equal(t, ChallengeTypeNone, request.ChallengeType)
		assert.Empty(t, request.Provider)
		assert.Nil(t, request.ProviderAccessConfig)
		assert.Nil(t, request.ProviderExtendedConfig)
		assert.True(t, request.ValidityNotBefore.IsZero())
		assert.True(t, request.ValidityNotAfter.IsZero())
		assert.Empty(t, request.ACMEProfile)
		assert.Empty(t, request.ARIReplacesAccountUrl)
		assert.Empty(t, request.ARIReplacesCertId)
		assert.Equal(t, awsACMEMinCertifierTimeout, certifierConfig.Timeout)
	})

	t.Run("keeps longer timeout and quiet when already compliant", func(t *testing.T) {
		request := &ObtainCertificateRequest{
			DomainOrIPs:   []string{"example.com"},
			ChallengeType: ChallengeTypeNone,
		}
		certifierConfig := &lego.CertificateConfig{Timeout: 10 * time.Minute}

		notices, err := ApplyCAProviderPolicy(domain.CAProviderTypeAWSACME, domain.CertificateKeyAlgorithmTypeRSA2048, request, certifierConfig)
		require.NoError(t, err)
		assert.Empty(t, notices)
		assert.Equal(t, 10*time.Minute, certifierConfig.Timeout)
	})

	t.Run("drops custom validity when only not-before is set", func(t *testing.T) {
		request := &ObtainCertificateRequest{
			DomainOrIPs:       []string{"example.com"},
			ChallengeType:     ChallengeTypeNone,
			ValidityNotBefore: time.Now(),
		}

		notices, err := ApplyCAProviderPolicy(domain.CAProviderTypeAWSACME, domain.CertificateKeyAlgorithmTypeRSA2048, request, &lego.CertificateConfig{Timeout: awsACMEMinCertifierTimeout})
		require.NoError(t, err)
		assert.Len(t, notices, 1)
		assert.True(t, request.ValidityNotBefore.IsZero())
	})

	t.Run("nil certifier config", func(t *testing.T) {
		_, err := ApplyCAProviderPolicy(domain.CAProviderTypeAWSACME, domain.CertificateKeyAlgorithmTypeEC384, newRequest(), nil)
		require.NoError(t, err)
	})

	t.Run("rejects unsupported key algorithms", func(t *testing.T) {
		for _, alg := range []domain.CertificateKeyAlgorithmType{
			domain.CertificateKeyAlgorithmTypeEC256,
			domain.CertificateKeyAlgorithmTypeRSA3072,
			domain.CertificateKeyAlgorithmTypeRSA4096,
			domain.CertificateKeyAlgorithmTypeRSA8192,
			domain.CertificateKeyAlgorithmType(""),
		} {
			_, err := ApplyCAProviderPolicy(domain.CAProviderTypeAWSACME, alg, newRequest(), nil)
			require.Error(t, err, "key algorithm: %s", alg)
			assert.Contains(t, err.Error(), "does not support key algorithm")
		}
	})

	t.Run("rejects ip identifiers", func(t *testing.T) {
		for _, ip := range []string{"1.2.3.4", "2001:db8::1"} {
			request := newRequest()
			request.DomainOrIPs = append(request.DomainOrIPs, ip)

			_, err := ApplyCAProviderPolicy(domain.CAProviderTypeAWSACME, domain.CertificateKeyAlgorithmTypeRSA2048, request, nil)
			require.Error(t, err, "ip: %s", ip)
			assert.Contains(t, err.Error(), "IP address")
		}
	})

	t.Run("nil request", func(t *testing.T) {
		_, err := ApplyCAProviderPolicy(domain.CAProviderTypeAWSACME, domain.CertificateKeyAlgorithmTypeRSA2048, nil, nil)
		require.Error(t, err)
	})
}

func TestGetCAProviderCertificateLifetimeDays(t *testing.T) {
	assert.Equal(t, 45, GetCAProviderCertificateLifetimeDays(domain.CAProviderTypeAWSACME))
	assert.Equal(t, 0, GetCAProviderCertificateLifetimeDays(domain.CAProviderTypeLetsEncrypt))
}

func TestIsKeyAlgorithmAllowedByCAProvider(t *testing.T) {
	for _, alg := range []domain.CertificateKeyAlgorithmType{
		domain.CertificateKeyAlgorithmTypeRSA2048,
		domain.CertificateKeyAlgorithmTypeEC384,
	} {
		assert.True(t, IsKeyAlgorithmAllowedByCAProvider(domain.CAProviderTypeAWSACME, alg), "key algorithm: %s", alg)
	}
	for _, alg := range []domain.CertificateKeyAlgorithmType{
		domain.CertificateKeyAlgorithmTypeEC256, // ACM ACME 自 2027-01-06 起拒绝 ECDSA P-256
		domain.CertificateKeyAlgorithmTypeRSA3072,
		domain.CertificateKeyAlgorithmTypeRSA4096,
		domain.CertificateKeyAlgorithmTypeRSA8192,
	} {
		assert.False(t, IsKeyAlgorithmAllowedByCAProvider(domain.CAProviderTypeAWSACME, alg), "key algorithm: %s", alg)
		assert.True(t, IsKeyAlgorithmAllowedByCAProvider(domain.CAProviderTypeLetsEncrypt, alg), "key algorithm: %s", alg)
	}
}
