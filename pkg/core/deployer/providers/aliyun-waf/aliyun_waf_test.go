package aliyunwaf

import (
	"context"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync/atomic"
	"testing"

	"github.com/alibabacloud-go/tea/tea"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/certimate-go/certimate/pkg/core"
)

type testCertmgr struct {
	core.Certmgr
}

func (testCertmgr) Upload(context.Context, string, string) (*core.CertmgrUploadResult, error) {
	return &core.CertmgrUploadResult{
		ExtendedData: map[string]any{"CertIdWithRegion": "123-cn-hangzhou"},
	}, nil
}

func TestDeployCNAMEWithSharedBackend(t *testing.T) {
	var writes atomic.Int32
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		q := r.URL.Query()
		assert.Equal(t, "waf-test", q.Get("InstanceId"))
		assert.Equal(t, "cn-hangzhou", q.Get("RegionId"))
		assert.Equal(t, "www.example.com", q.Get("Domain"))
		switch action := r.Header.Get("X-Acs-Action"); action {
		case "DescribeDomainDetail":
			io.WriteString(w, `{
				"Listen": {
					"HttpPorts": [80], "HttpsPorts": [443], "CertId": "old-cn-hangzhou",
					"TLSVersion": "tlsv1.2", "EnableTLSv3": false,
					"CipherSuite": 99, "CustomCiphers": ["ECDHE-RSA-AES128-GCM-SHA256"]
				},
				"Redirect": {"Backends": [{"Backend": "192.0.2.1"}, {"Backend": "192.0.2.1"}]}
			}`)
		case "ModifyDomainCert":
			assert.Equal(t, "123-cn-hangzhou", q.Get("CertId"))
			assert.Equal(t, "tlsv1.2", q.Get("TLSVersion"))
			assert.Equal(t, "false", q.Get("EnableTLSv3"))
			assert.Equal(t, "99", q.Get("CipherSuite"))
			assert.Equal(t, "ECDHE-RSA-AES128-GCM-SHA256", q.Get("CustomCiphers.1"))
			assert.NotContains(t, q, "Listen")
			assert.NotContains(t, q, "Redirect")
			if writes.Add(1) == 1 {
				w.WriteHeader(http.StatusForbidden)
				io.WriteString(w, `{"Code":"Forbidden.RAM","Message":"Access denied","RequestId":"denied"}`)
				return
			}
			io.WriteString(w, `{"RequestId":"success"}`)
		default:
			t.Errorf("unexpected WAF action %q", action)
			w.WriteHeader(http.StatusBadRequest)
			io.WriteString(w, `{"Code":"InvalidBackend","Message":"duplicate backend"}`)
		}
	}))
	defer server.Close()

	d, err := NewDeployer(&DeployerConfig{
		AccessKeyId: "test", AccessKeySecret: "test", Region: "cn-hangzhou",
		ServiceVersion: "3.0", ServiceType: SERVICE_TYPE_CNAME,
		InstanceId: "waf-test", Domain: "www.example.com",
	})
	require.NoError(t, err)
	d.SetLogger(nil)
	d.sdkCertmgr = testCertmgr{}
	d.sdkClient.Protocol = tea.String("http")
	d.sdkClient.Endpoint = tea.String(strings.TrimPrefix(server.URL, "http://"))

	_, err = d.Deploy(t.Context(), "cert", "key")
	require.ErrorContains(t, err, "waf.ModifyDomainCert")
	require.ErrorContains(t, err, "Forbidden.RAM")
	_, err = d.Deploy(t.Context(), "cert", "key")
	require.NoError(t, err)
	assert.EqualValues(t, 2, writes.Load())
}
