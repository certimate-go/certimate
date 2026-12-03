package tencentcloudga2

import (
	"context"
	"fmt"
	"io"
	"net/http"
	"slices"
	"strings"
	"testing"
)

func TestDeployToListenerUsesGA2Region(t *testing.T) {
	for _, tt := range []struct {
		name     string
		endpoint string
		wantHost string
	}{
		{name: "default endpoint", wantHost: "ga2.tencentcloudapi.com"},
		{name: "regional endpoint", endpoint: "ga2.ap-guangzhou.tencentcloudapi.com", wantHost: "ga2.ap-guangzhou.tencentcloudapi.com"},
	} {
		t.Run(tt.name, func(t *testing.T) {
			deployer, err := NewDeployer(&DeployerConfig{
				SecretId:      "test-secret-id",
				SecretKey:     "test-secret-key",
				Endpoint:      tt.endpoint,
				DeployTarget:  DEPLOY_TARGET_LISTENER,
				AcceleratorId: "ga-test",
				ListenerId:    "lsr-test",
			})
			if err != nil {
				t.Fatal(err)
			}

			var actions []string
			deployer.sdkClients.GA2.WithHttpTransport(roundTripFunc(func(req *http.Request) (*http.Response, error) {
				action := req.Header.Get("X-TC-Action")
				actions = append(actions, action)
				if got := req.Header.Get("X-TC-Region"); got != "ap-guangzhou" {
					t.Errorf("%s: X-TC-Region = %q, want ap-guangzhou", action, got)
				}
				if got := req.URL.Host; got != tt.wantHost {
					t.Errorf("%s: host = %q, want %q", action, got, tt.wantHost)
				}

				var body string
				switch action {
				case "DescribeListeners":
					body = `{"Response":{"ListenerSet":[{"ListenerId":"lsr-test","ServerCertificates":[]}],"TotalCount":1,"RequestId":"test-describe"}}`
				case "ModifyListener":
					body = `{"Response":{"RequestId":"test-modify"}}`
				default:
					return nil, fmt.Errorf("unexpected GA2 action %q", action)
				}
				return &http.Response{
					StatusCode: http.StatusOK,
					Header:     make(http.Header),
					Body:       io.NopCloser(strings.NewReader(body)),
				}, nil
			}))

			if err := deployer.deployToListener(context.Background(), "cert-test", nil); err != nil {
				t.Fatal(err)
			}
			if want := []string{"DescribeListeners", "ModifyListener"}; !slices.Equal(actions, want) {
				t.Errorf("actions = %v, want %v", actions, want)
			}
		})
	}
}

type roundTripFunc func(*http.Request) (*http.Response, error)

func (f roundTripFunc) RoundTrip(req *http.Request) (*http.Response, error) {
	return f(req)
}
