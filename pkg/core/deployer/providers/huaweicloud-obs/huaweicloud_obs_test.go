package huaweicloudobs

import (
	"context"
	"encoding/xml"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/certimate-go/certimate/pkg/core"
	obssdk "github.com/certimate-go/certimate/pkg/sdk3rd/huaweicloud/obs"
)

type stubCertmgr struct{ core.Certmgr }

func (stubCertmgr) Upload(context.Context, string, string) (*core.CertmgrUploadResult, error) {
	return &core.CertmgrUploadResult{CertName: "example", CertId: "cert-id"}, nil
}

func TestDeploySendsFullChainInCertificateOnly(t *testing.T) {
	const fullChain = "-----BEGIN CERTIFICATE-----\nleaf\n-----END CERTIFICATE-----\n" +
		"-----BEGIN CERTIFICATE-----\nintermediate\n-----END CERTIFICATE-----\n"
	var body struct {
		Certificate      string
		CertificateChain *string
	}
	server := httptest.NewServer(http.HandlerFunc(func(_ http.ResponseWriter, r *http.Request) {
		if err := xml.NewDecoder(r.Body).Decode(&body); err != nil {
			t.Error(err)
		}
	}))
	client, err := obssdk.NewClient(server.URL, obssdk.WithAkSk("ak", "sk"), obssdk.WithRegion("cn-east-3"))
	if err != nil {
		server.Close()
		t.Fatal(err)
	}
	d := &Deployer{
		config:     &DeployerConfig{Region: "cn-east-3", Bucket: "bucket", Domain: "example.com"},
		logger:     slog.New(slog.DiscardHandler),
		sdkClient:  client,
		sdkCertmgr: stubCertmgr{},
	}
	_, err = d.Deploy(t.Context(), fullChain, "private-key")
	server.Close()
	if err != nil {
		t.Fatal(err)
	}
	if body.Certificate != fullChain {
		t.Error("Certificate must contain the full PEM chain")
	}
	if body.CertificateChain != nil {
		t.Error("unexpected CertificateChain element in OBS request")
	}
}
