package certacme

import (
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/certimate-go/certimate/internal/domain"
)

func TestGetCADirUrl(t *testing.T) {
	const awsDirUrl = "https://acm-acme-enroll.us-east-1.api.aws/a1b2c3d4-5678-90ab-cdef-EXAMPLE11111/directory"

	testCases := []struct {
		name         string
		provider     domain.CAProviderType
		accessConfig map[string]any
		keyAlgorithm domain.CertificateKeyAlgorithmType
		expected     string
		expectedErr  string
	}{
		{
			name:     "letsencrypt",
			provider: domain.CAProviderTypeLetsEncrypt,
			expected: "https://acme-v02.api.letsencrypt.org/directory",
		},
		{
			name:         "sslcom ecc",
			provider:     domain.CAProviderTypeSSLCom,
			keyAlgorithm: domain.CertificateKeyAlgorithmTypeEC256,
			expected:     "https://acme.ssl.com/sslcom-dv-ecc",
		},
		{
			name:         "sectigo ov",
			provider:     domain.CAProviderTypeSectigo,
			accessConfig: map[string]any{"validationType": "OV"},
			expected:     "https://acme.sectigo.com/v2/OV",
		},
		{
			name:         "acmeca",
			provider:     domain.CAProviderTypeACMECA,
			accessConfig: map[string]any{"endpoint": "https://example.com/acme/directory"},
			expected:     "https://example.com/acme/directory",
		},
		{
			name:         "acmeca empty",
			provider:     domain.CAProviderTypeACMECA,
			accessConfig: map[string]any{},
			expectedErr:  "empty",
		},
		{
			name:         "awsacme",
			provider:     domain.CAProviderTypeAWSACME,
			accessConfig: map[string]any{"endpoint": awsDirUrl, "eabKid": "kid", "eabHmacKey": "hmac"},
			expected:     awsDirUrl,
		},
		{
			name:         "awsacme trailing slash and spaces",
			provider:     domain.CAProviderTypeAWSACME,
			accessConfig: map[string]any{"endpoint": "  " + awsDirUrl + "/  "},
			expected:     awsDirUrl,
		},
		{
			name:         "awsacme empty",
			provider:     domain.CAProviderTypeAWSACME,
			accessConfig: map[string]any{"endpoint": "  "},
			expectedErr:  "empty",
		},
		{
			name:        "awsacme missing config",
			provider:    domain.CAProviderTypeAWSACME,
			expectedErr: "empty",
		},
		{
			name:         "awsacme http",
			provider:     domain.CAProviderTypeAWSACME,
			accessConfig: map[string]any{"endpoint": "http://acm-acme-enroll.us-east-1.api.aws/x/directory"},
			expectedErr:  "https",
		},
		{
			name:         "awsacme garbage",
			provider:     domain.CAProviderTypeAWSACME,
			accessConfig: map[string]any{"endpoint": "not a url"},
			expectedErr:  "https",
		},
		{
			name:        "unknown",
			provider:    domain.CAProviderType("unknown"),
			expectedErr: "empty",
		},
	}

	for _, tc := range testCases {
		t.Run(tc.name, func(t *testing.T) {
			actual, err := getCADirUrl(tc.provider, tc.accessConfig, tc.keyAlgorithm)
			if tc.expectedErr != "" {
				require.Error(t, err)
				assert.Contains(t, err.Error(), tc.expectedErr)
				return
			}

			require.NoError(t, err)
			assert.Equal(t, tc.expected, actual)
		})
	}
}
