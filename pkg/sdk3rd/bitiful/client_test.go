package bitiful_test

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/samber/lo"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/certimate-go/certimate/pkg/sdk3rd/bitiful"
)

func TestNewClient_EmptyToken(t *testing.T) {
	client, err := bitiful.NewClient()
	require.Error(t, err)
	assert.Nil(t, client)
}

func TestUpdateCertWithContext_Success(t *testing.T) {
	const testToken = "test-raw-bitiful-token"

	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		assert.Equal(t, http.MethodPost, r.Method)
		assert.Equal(t, "/cert/update", r.URL.Path)
		assert.Equal(t, testToken, r.Header.Get("Authorization"))
		assert.Contains(t, r.Header.Get("Content-Type"), "application/json")

		var body map[string]string
		err := json.NewDecoder(r.Body).Decode(&body)
		require.NoError(t, err)
		assert.Equal(t, "my-domain-cert", body["cert_name"])
		assert.Equal(t, "-----BEGIN CERTIFICATE-----\nCERT\n-----END CERTIFICATE-----", body["cert_content"])
		assert.Equal(t, "-----BEGIN PRIVATE KEY-----\nKEY\n-----END PRIVATE KEY-----", body["cert_private_key"])

		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write([]byte(`{"message":"ok","cert_id":"64f0c1d2e3","changed":true}`))
	}))
	defer server.Close()

	client, err := bitiful.NewClient(
		bitiful.WithEndpoint(server.URL),
		bitiful.WithApiToken(testToken),
	)
	require.NoError(t, err)

	resp, err := client.UpdateCertWithContext(context.Background(), &bitiful.UpdateCertRequest{
		CertName:       lo.ToPtr("my-domain-cert"),
		CertContent:    lo.ToPtr("-----BEGIN CERTIFICATE-----\nCERT\n-----END CERTIFICATE-----"),
		CertPrivateKey: lo.ToPtr("-----BEGIN PRIVATE KEY-----\nKEY\n-----END PRIVATE KEY-----"),
	})
	require.NoError(t, err)
	require.NotNil(t, resp)
	assert.Equal(t, "ok", resp.GetMessage())
	assert.Equal(t, "64f0c1d2e3", resp.CertId)
	assert.True(t, resp.Changed)
}

func TestUpdateCertWithContext_ErrorStatus(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusNotFound)
		_, _ = w.Write([]byte(`{"message":"证书不存在"}`))
	}))
	defer server.Close()

	client, err := bitiful.NewClient(
		bitiful.WithEndpoint(server.URL),
		bitiful.WithApiToken("test-token"),
	)
	require.NoError(t, err)

	resp, err := client.UpdateCertWithContext(context.Background(), &bitiful.UpdateCertRequest{
		CertName:       lo.ToPtr("missing-cert"),
		CertContent:    lo.ToPtr("cert"),
		CertPrivateKey: lo.ToPtr("key"),
	})
	require.Error(t, err)
	assert.Contains(t, err.Error(), "404")
	assert.Contains(t, err.Error(), "证书不存在")
	require.NotNil(t, resp)
	assert.Equal(t, "证书不存在", resp.GetMessage())
}
