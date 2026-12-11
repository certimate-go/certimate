//go:build tester

package pingwaf_test

import (
	"strings"
	"testing"

	"github.com/stretchr/testify/require"

	tester "github.com/certimate-go/certimate/pkg/core/deployer/providers-tester"
	impl "github.com/certimate-go/certimate/pkg/core/deployer/providers/pingwaf"
)

var (
	fp                      = tester.InitArgs("PINGWAF_")
	fTestCertPath           string
	fTestKeyPath            string
	fServerUrl              string
	fEmail                  string
	fPassword               string
	fAutoCreateWhenNotMatch bool
	fCertificateIds         string
)

func init() {
	fp.DefineString(&fTestCertPath, "TESTCERTPATH")
	fp.DefineString(&fTestKeyPath, "TESTKEYPATH")
	fp.DefineString(&fServerUrl, "SERVERURL")
	fp.DefineString(&fEmail, "EMAIL")
	fp.DefineString(&fPassword, "PASSWORD")
	fp.DefineBool(&fAutoCreateWhenNotMatch, "AUTO_CREATE")
	fp.DefineString(&fCertificateIds, "CERTIFICATE_IDS")
}

/*
Shell command to run this test:

	go test -tags=tester -v ./pingwaf_test.go -args \
	--PINGWAF_TESTCERTPATH="/path/to/your-test-cert.pem" \
	--PINGWAF_TESTKEYPATH="/path/to/your-test-key.pem" \
	--PINGWAF_SERVERURL="http://127.0.0.1:9080/" \
	--PINGWAF_EMAIL="admin@pingwaf.local" \
	--PINGWAF_PASSWORD="pingwaf123" \
	--PINGWAF_AUTO_CREATE=true \
	--PINGWAF_CERTIFICATE_IDS="xxxx-xxxx-xxxx-xxxx-xxxx"
*/

func TestProvider(t *testing.T) {
	fp.Parse()

	t.Run("Deploy_AutoMatch", func(t *testing.T) {
		provider, err := impl.NewDeployer(&impl.DeployerConfig{
			ServerUrl:                fServerUrl,
			Email:                    fEmail,
			Password:                 fPassword,
			AllowInsecureConnections: true,
			DeployTarget:             impl.DEPLOY_TARGET_AUTO_MATCH,
			AutoCreateWhenNotMatch:   fAutoCreateWhenNotMatch,
			CertificateIds:           []string{},
		})
		require.NoError(t, err)

		tester.Deploy(t, provider, tester.DeployInput{CertPath: fTestCertPath, KeyPath: fTestKeyPath})
	})

	certIds := strings.Split(fCertificateIds, ";")
	t.Run("Deploy_CertID", func(t *testing.T) {
		provider, err := impl.NewDeployer(&impl.DeployerConfig{
			ServerUrl:                fServerUrl,
			Email:                    fEmail,
			Password:                 fPassword,
			AllowInsecureConnections: true,
			DeployTarget:             impl.DEPLOY_TARGET_CERTIFICATE,
			AutoCreateWhenNotMatch:   fAutoCreateWhenNotMatch,
			CertificateIds:           certIds,
		})
		require.NoError(t, err)

		tester.Deploy(t, provider, tester.DeployInput{CertPath: fTestCertPath, KeyPath: fTestKeyPath})
	})
}
