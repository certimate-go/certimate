package engine

import (
	"context"
	"crypto/tls"
	"crypto/x509"
	"encoding/pem"
	"errors"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/certimate-go/certimate/internal/domain"
)

type uploadOutputs struct{ workflowOutputRepository }

func (uploadOutputs) GetByWorkflowIdAndNodeId(context.Context, string, string) (*domain.WorkflowOutput, error) {
	return nil, nil
}

type uploadedCertificates struct {
	certificateRepository
	saved *domain.Certificate
}

func (r *uploadedCertificates) Save(_ context.Context, cert *domain.Certificate) (*domain.Certificate, error) {
	r.saved = cert
	return cert, nil
}

func TestUploadURLVerification(t *testing.T) {
	mux := http.NewServeMux()
	server := httptest.NewTLSServer(mux)
	defer server.Close()
	other := httptest.NewTLSServer(mux)
	defer other.Close()
	plain := httptest.NewServer(mux)
	defer plain.Close()

	key, err := x509.MarshalPKCS8PrivateKey(server.TLS.Certificates[0].PrivateKey)
	if err != nil {
		t.Fatal(err)
	}
	mux.HandleFunc("/cert", func(w http.ResponseWriter, _ *http.Request) {
		pem.Encode(w, &pem.Block{Type: "CERTIFICATE", Bytes: server.Certificate().Raw})
	})
	mux.HandleFunc("/key", func(w http.ResponseWriter, _ *http.Request) {
		pem.Encode(w, &pem.Block{Type: "PRIVATE KEY", Bytes: key})
	})
	mux.Handle("/loop", http.RedirectHandler("/loop", http.StatusFound))
	mux.Handle("/same", http.RedirectHandler("/cert", http.StatusFound))
	mux.Handle("/cross", http.RedirectHandler(other.URL+"/cert", http.StatusFound))
	mux.Handle("/downgrade", http.RedirectHandler(plain.URL+"/cert", http.StatusFound))

	for _, tc := range []struct {
		name                        string
		path                        string
		skipCert, skipKey           any
		wantTLSFailure, wantSuccess bool
	}{
		{"legacy node", "/cert", nil, nil, false, true},
		{"legacy certificate URL", "/cert", nil, true, false, true},
		{"legacy private key URL", "/cert", true, nil, false, true},
		{"verify new certificate URL", "/cert", false, nil, true, false},
		{"verify new private key URL", "/cert", nil, false, true, false},
		{"invalid setting", "/cert", "invalid", nil, true, false},
		{"new node", "/cert", false, false, true, false},
		{"certificate only", "/cert", true, false, true, false},
		{"private key only", "/cert", false, true, true, false},
		{"both explicitly trusted", "/cert", true, true, false, true},
		{"same origin redirect", "/same", true, true, false, true},
		{"cross origin redirect", "/cross", true, true, false, true},
		{"downgrade redirect", "/downgrade", true, true, false, true},
		{"redirect loop", "/loop", true, true, false, false},
	} {
		t.Run(tc.name, func(t *testing.T) {
			config := domain.WorkflowNodeConfig{
				"source":      BizUploadSourceURL,
				"certificate": server.URL + tc.path,
				"privateKey":  server.URL + "/key",
			}
			if tc.skipCert != nil {
				config["certificateUrlSkipTlsVerify"] = tc.skipCert
			}
			if tc.skipKey != nil {
				config["privateKeyUrlSkipTlsVerify"] = tc.skipKey
			}
			certs := &uploadedCertificates{}
			executor := &bizUploadNodeExecutor{
				nodeExecutor:    nodeExecutor{logger: slog.New(slog.DiscardHandler)},
				certificateRepo: certs,
				wfoutputRepo:    uploadOutputs{},
			}
			ctx := (&NodeExecutionContext{}).SetContext(t.Context()).SetExecutingNode(&Node{Data: domain.WorkflowNodeData{Config: config}})
			_, err := executor.Execute(ctx)
			var tlsErr *tls.CertificateVerificationError
			if tc.wantTLSFailure && !errors.As(err, &tlsErr) {
				t.Fatalf("expected TLS verification failure, got %v", err)
			}
			if (err == nil) != tc.wantSuccess || (certs.saved != nil) != tc.wantSuccess {
				t.Fatalf("unexpected upload result, saved=%t, err=%v", certs.saved != nil, err)
			}
		})
	}
}
