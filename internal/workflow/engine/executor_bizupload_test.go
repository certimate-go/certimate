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
	mux.Handle("/same", http.RedirectHandler("/cert", http.StatusFound))
	mux.Handle("/cross", http.RedirectHandler(other.URL+"/cert", http.StatusFound))
	mux.Handle("/downgrade", http.RedirectHandler(plain.URL+"/cert", http.StatusFound))

	for _, tc := range []struct {
		name                        string
		path                        string
		skipCert, skipKey           bool
		wantTLSFailure, wantSuccess bool
	}{
		{"default", "/cert", false, false, true, false},
		{"certificate only", "/cert", true, false, true, false},
		{"private key only", "/cert", false, true, true, false},
		{"both explicitly trusted", "/cert", true, true, false, true},
		{"same origin redirect", "/same", true, true, false, true},
		{"cross origin redirect", "/cross", true, true, false, false},
		{"downgrade redirect", "/downgrade", true, true, false, false},
	} {
		t.Run(tc.name, func(t *testing.T) {
			config := domain.WorkflowNodeConfig{
				"source":      BizUploadSourceURL,
				"certificate": server.URL + tc.path,
				"privateKey":  server.URL + "/key",
			}
			if tc.skipCert {
				config["certificateUrlSkipTlsVerify"] = true
			}
			if tc.skipKey {
				config["privateKeyUrlSkipTlsVerify"] = true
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
