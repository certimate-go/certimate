package bitiful_test

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/certimate-go/certimate/pkg/core"
	cmgrimpl "github.com/certimate-go/certimate/pkg/core/certmgr/providers/bitiful"
	dplyimpl "github.com/certimate-go/certimate/pkg/core/deployer/providers/bitiful"
)

func TestCertmgr_UploadUnsupported(t *testing.T) {
	cmgr, err := cmgrimpl.NewCertmgr(&cmgrimpl.CertmgrConfig{
		ApiToken: "test-token",
	})
	require.NoError(t, err)

	res, err := cmgr.Upload(context.Background(), "cert", "key")
	assert.Nil(t, res)
	assert.ErrorIs(t, err, core.ErrUnsupported)
}

func TestDeployer_MissingCertificateName(t *testing.T) {
	deployer, err := dplyimpl.NewDeployer(&dplyimpl.DeployerConfig{
		ApiToken:        "test-token",
		CertificateName: "   ",
	})
	require.NoError(t, err)
	deployer.SetLogger(nil)

	res, err := deployer.Deploy(context.Background(), "cert-pem", "key-pem")
	assert.Nil(t, res)
	require.Error(t, err)
	assert.Contains(t, err.Error(), "certificateName")
}

func TestDeployer_ReplaceSuccess(t *testing.T) {
	var receivedBody map[string]string
	var receivedAuth string

	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		receivedAuth = r.Header.Get("Authorization")
		_ = json.NewDecoder(r.Body).Decode(&receivedBody)

		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write([]byte(`{"message":"ok","cert_id":"64f0c1d2e3","changed":true}`))
	}))
	defer server.Close()

	deployer, err := dplyimpl.NewDeployer(&dplyimpl.DeployerConfig{
		ApiToken:        "my-bitiful-token",
		ApiEndpoint:     server.URL,
		CertificateName: " my-existing-cert ",
	})
	require.NoError(t, err)
	deployer.SetLogger(nil)

	res, err := deployer.Deploy(context.Background(), "fullchain-pem", "privkey-pem")
	require.NoError(t, err)
	require.NotNil(t, res)
	assert.Equal(t, "my-bitiful-token", receivedAuth)
	assert.Equal(t, "my-existing-cert", receivedBody["cert_name"])
	assert.Equal(t, "fullchain-pem", receivedBody["cert_content"])
	assert.Equal(t, "privkey-pem", receivedBody["cert_private_key"])
}
