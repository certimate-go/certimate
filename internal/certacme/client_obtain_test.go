package certacme

import (
	"context"
	"crypto/ecdsa"
	"crypto/elliptic"
	"crypto/rand"
	"crypto/x509"
	"crypto/x509/pkix"
	"encoding/base64"
	"encoding/json"
	"encoding/pem"
	"fmt"
	"io"
	"math/big"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/go-acme/lego/v5/acme"
	"github.com/go-acme/lego/v5/certcrypto"
	"github.com/go-acme/lego/v5/lego"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/certimate-go/certimate/internal/domain"
	xcert "github.com/certimate-go/certimate/pkg/utils/cert"
)

// stubPreValidatedACMEServer 模拟一个"预先验证标识符"的 ACME 服务端（行为参照 AWS ACM ACME）：
// newOrder 直接返回 ready 状态的订单，授权为 valid 且不提供任何质询。
type stubPreValidatedACMEServer struct {
	srv *httptest.Server

	caKey  *ecdsa.PrivateKey
	caCert *x509.Certificate
	caPEM  []byte

	authzStatus string

	mu          sync.Mutex
	identifiers []acme.Identifier
	issued      bool
	leafPEM     []byte
	nonce       atomic.Int64
}

func newStubPreValidatedACMEServer(t *testing.T, authzStatus string) *stubPreValidatedACMEServer {
	t.Helper()

	caKey, err := ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
	require.NoError(t, err)

	caTpl := &x509.Certificate{
		SerialNumber:          big.NewInt(1),
		Subject:               pkix.Name{CommonName: "Stub ACME Test CA"},
		NotBefore:             time.Now().Add(-time.Hour),
		NotAfter:              time.Now().Add(24 * time.Hour),
		IsCA:                  true,
		KeyUsage:              x509.KeyUsageCertSign,
		BasicConstraintsValid: true,
	}
	caDER, err := x509.CreateCertificate(rand.Reader, caTpl, caTpl, &caKey.PublicKey, caKey)
	require.NoError(t, err)
	caCert, err := x509.ParseCertificate(caDER)
	require.NoError(t, err)

	s := &stubPreValidatedACMEServer{
		caKey:       caKey,
		caCert:      caCert,
		caPEM:       pem.EncodeToMemory(&pem.Block{Type: "CERTIFICATE", Bytes: caDER}),
		authzStatus: authzStatus,
	}
	s.srv = httptest.NewTLSServer(http.HandlerFunc(s.handle))
	t.Cleanup(s.srv.Close)

	return s
}

func (s *stubPreValidatedACMEServer) url(path string) string {
	return s.srv.URL + path
}

func (s *stubPreValidatedACMEServer) handle(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Replay-Nonce", fmt.Sprintf("nonce-%d", s.nonce.Add(1)))

	if r.URL.Path == "/directory" {
		s.writeJSON(w, http.StatusOK, map[string]any{
			"newNonce":   s.url("/nonce"),
			"newAccount": s.url("/account"),
			"newOrder":   s.url("/order"),
			"revokeCert": s.url("/revoke"),
			"keyChange":  s.url("/keychange"),
			"meta":       map[string]any{"externalAccountRequired": true},
		})
		return
	}

	if r.URL.Path == "/nonce" {
		w.WriteHeader(http.StatusOK)
		return
	}

	payload, err := decodeJWSPayload(r.Body)
	if err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}

	s.mu.Lock()
	defer s.mu.Unlock()

	switch {
	case r.URL.Path == "/order":
		req := acme.Order{}
		if err := json.Unmarshal(payload, &req); err != nil {
			http.Error(w, err.Error(), http.StatusBadRequest)
			return
		}
		s.identifiers = req.Identifiers

		w.Header().Set("Location", s.url("/order/1"))
		s.writeJSON(w, http.StatusCreated, s.order("ready"))

	case strings.HasPrefix(r.URL.Path, "/authz/"):
		var idx int
		fmt.Sscanf(strings.TrimPrefix(r.URL.Path, "/authz/"), "%d", &idx)
		s.writeJSON(w, http.StatusOK, map[string]any{
			"status":     s.authzStatus,
			"identifier": s.identifiers[idx],
			"challenges": []any{},
		})

	case r.URL.Path == "/finalize/1":
		req := struct {
			CSR string `json:"csr"`
		}{}
		if err := json.Unmarshal(payload, &req); err != nil {
			http.Error(w, err.Error(), http.StatusBadRequest)
			return
		}
		if err := s.issue(req.CSR); err != nil {
			http.Error(w, err.Error(), http.StatusBadRequest)
			return
		}

		// 与 AWS 一致：finalize 先返回 processing，需要客户端轮询订单
		s.writeJSON(w, http.StatusOK, s.order("processing"))

	case r.URL.Path == "/order/1":
		s.writeJSON(w, http.StatusOK, s.order("valid"))

	case r.URL.Path == "/cert/1":
		w.Header().Set("Content-Type", "application/pem-certificate-chain")
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write(append(append([]byte{}, s.leafPEM...), s.caPEM...))

	default:
		http.NotFound(w, r)
	}
}

func (s *stubPreValidatedACMEServer) order(status string) map[string]any {
	authzs := make([]string, len(s.identifiers))
	for i := range s.identifiers {
		authzs[i] = s.url(fmt.Sprintf("/authz/%d", i))
	}

	order := map[string]any{
		"status":         status,
		"identifiers":    s.identifiers,
		"authorizations": authzs,
		"finalize":       s.url("/finalize/1"),
	}
	if status == "valid" && s.issued {
		order["certificate"] = s.url("/cert/1")
	}
	return order
}

func (s *stubPreValidatedACMEServer) issue(csrB64 string) error {
	csrDER, err := base64.RawURLEncoding.DecodeString(csrB64)
	if err != nil {
		return err
	}

	csr, err := x509.ParseCertificateRequest(csrDER)
	if err != nil {
		return err
	}

	leafTpl := &x509.Certificate{
		SerialNumber: big.NewInt(2),
		Subject:      pkix.Name{CommonName: csr.Subject.CommonName},
		DNSNames:     csr.DNSNames,
		NotBefore:    time.Now().Add(-time.Minute),
		NotAfter:     time.Now().Add(45 * 24 * time.Hour),
		KeyUsage:     x509.KeyUsageDigitalSignature,
		ExtKeyUsage:  []x509.ExtKeyUsage{x509.ExtKeyUsageServerAuth},
	}
	leafDER, err := x509.CreateCertificate(rand.Reader, leafTpl, s.caCert, csr.PublicKey, s.caKey)
	if err != nil {
		return err
	}

	s.leafPEM = pem.EncodeToMemory(&pem.Block{Type: "CERTIFICATE", Bytes: leafDER})
	s.issued = true
	return nil
}

func (s *stubPreValidatedACMEServer) writeJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(v)
}

func decodeJWSPayload(body io.Reader) ([]byte, error) {
	raw, err := io.ReadAll(body)
	if err != nil {
		return nil, err
	}

	jws := struct {
		Payload string `json:"payload"`
	}{}
	if err := json.Unmarshal(raw, &jws); err != nil {
		return nil, err
	}

	return base64.RawURLEncoding.DecodeString(jws.Payload)
}

func newStubACMEClient(t *testing.T, s *stubPreValidatedACMEServer) *ACMEClient {
	t.Helper()

	accountKey, err := ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
	require.NoError(t, err)
	accountKeyPEM, err := xcert.ConvertECPrivateKeyToPEM(accountKey, false)
	require.NoError(t, err)

	account := &ACMEAccount{
		CA:               string(domain.CAProviderTypeACMECA),
		Email:            "test@example.com",
		PrivateKey:       accountKeyPEM,
		ACMEDirectoryUrl: s.url("/directory"),
		ACMEAccountUrl:   s.url("/account/1"),
		ResourceObject:   &acme.Account{Status: acme.StatusValid},
	}

	client, err := NewACMEClientWithAccount(account, func(cfg *lego.Config) error {
		cfg.HTTPClient = s.srv.Client()
		cfg.Certificate.Timeout = 10 * time.Second
		return nil
	})
	require.NoError(t, err)

	return client
}

func TestObtainCertificate_ChallengeNone_PreValidated(t *testing.T) {
	s := newStubPreValidatedACMEServer(t, acme.StatusValid)
	client := newStubACMEClient(t, s)

	resp, err := client.ObtainCertificate(context.Background(), &ObtainCertificateRequest{
		DomainOrIPs:    []string{"example.com", "*.example.com"},
		PrivateKeyType: certcrypto.RSA2048,
		ChallengeType:  ChallengeTypeNone,
	})
	require.NoError(t, err)

	leaf, err := xcert.ParseCertificateFromPEM(resp.FullChainCertificate)
	require.NoError(t, err)
	assert.ElementsMatch(t, []string{"example.com", "*.example.com"}, leaf.DNSNames)
	assert.NotEmpty(t, resp.PrivateKey)
	assert.Contains(t, resp.FullChainCertificate, strings.TrimSpace(string(s.caPEM)))
}

func TestObtainCertificate_ChallengeNone_PendingAuthorization(t *testing.T) {
	s := newStubPreValidatedACMEServer(t, acme.StatusPending)
	client := newStubACMEClient(t, s)

	_, err := client.ObtainCertificate(context.Background(), &ObtainCertificateRequest{
		DomainOrIPs:    []string{"sub.example.com"},
		PrivateKeyType: certcrypto.RSA2048,
		ChallengeType:  ChallengeTypeNone,
	})
	require.Error(t, err)
	assert.Contains(t, err.Error(), legoErrMsgNoSolvers)
	assert.Contains(t, err.Error(), "hint:")
}

func TestSetupChallengeSolver(t *testing.T) {
	s := newStubPreValidatedACMEServer(t, acme.StatusValid)
	client := newStubACMEClient(t, s)

	testCases := []struct {
		name        string
		request     *ObtainCertificateRequest
		expectedErr string
	}{
		{
			name:    "none",
			request: &ObtainCertificateRequest{ChallengeType: ChallengeTypeNone},
		},
		{
			name:    "none (case insensitive)",
			request: &ObtainCertificateRequest{ChallengeType: "NONE"},
		},
		{
			name:        "unsupported",
			request:     &ObtainCertificateRequest{ChallengeType: "tls-alpn-01"},
			expectedErr: "unsupported challenge type",
		},
		{
			name:        "empty",
			request:     &ObtainCertificateRequest{ChallengeType: ""},
			expectedErr: "unsupported challenge type",
		},
	}

	for _, tc := range testCases {
		t.Run(tc.name, func(t *testing.T) {
			err := client.setupChallengeSolver(tc.request)
			if tc.expectedErr == "" {
				assert.NoError(t, err)
			} else {
				require.Error(t, err)
				assert.Contains(t, err.Error(), tc.expectedErr)
			}
		})
	}
}

func TestExplainObtainError(t *testing.T) {
	noSolverErr := fmt.Errorf("resolver: one or more domains had a problem: [x.example.com: prober: %s]", legoErrMsgNoSolvers)

	testCases := []struct {
		name          string
		ca            domain.CAProviderType
		challengeType string
		err           error
		expectHint    bool
	}{
		{
			name:          "nil error",
			ca:            domain.CAProviderTypeACMECA,
			challengeType: ChallengeTypeNone,
			err:           nil,
		},
		{
			name:          "no solvers with challenge none",
			ca:            domain.CAProviderTypeACMECA,
			challengeType: ChallengeTypeNone,
			err:           noSolverErr,
			expectHint:    true,
		},
		{
			name:          "no solvers with challenge dns-01",
			ca:            domain.CAProviderTypeLetsEncrypt,
			challengeType: ChallengeTypeDNS01,
			err:           noSolverErr,
			expectHint:    false,
		},
		{
			name:          "unrelated error",
			ca:            domain.CAProviderTypeLetsEncrypt,
			challengeType: ChallengeTypeNone,
			err:           fmt.Errorf("boom"),
			expectHint:    false,
		},
	}

	for _, tc := range testCases {
		t.Run(tc.name, func(t *testing.T) {
			err := explainObtainError(tc.ca, tc.challengeType, tc.err)
			if tc.err == nil {
				assert.NoError(t, err)
				return
			}

			assert.ErrorIs(t, err, tc.err)
			if tc.expectHint {
				assert.Contains(t, err.Error(), "hint:")
			} else {
				assert.Equal(t, tc.err.Error(), err.Error())
			}
		})
	}
}
