//go:build tester

package pingwaf_console_test

import (
	"testing"

	"github.com/stretchr/testify/require"

	tester "github.com/certimate-go/certimate/pkg/core/deployer/providers-tester"
	impl "github.com/certimate-go/certimate/pkg/core/deployer/providers/pingwaf"
)

var (
	fp            = tester.InitArgs("PINGWAF_")
	fTestCertPath string
	fTestKeyPath  string
	fServerUrl    string
	fEmail        string
	fPassword     string
)

func init() {
	fp.DefineString(&fTestCertPath, "TESTCERTPATH")
	fp.DefineString(&fTestKeyPath, "TESTKEYPATH")
	fp.DefineString(&fServerUrl, "SERVERURL")
	fp.DefineString(&fEmail, "EMAIL")
	fp.DefineString(&fPassword, "PASSWORD")
}

/*
Shell command to run this test:

	go test -tags=tester -v ./pingwaf_console_test.go -args \
	--PINGWAF_TESTCERTPATH="/path/to/your-test-cert.pem" \
	--PINGWAF_TESTKEYPATH="/path/to/your-test-key.pem" \
	--PINGWAF_SERVERURL="http://127.0.0.1:9080/" \
	--PINGWAF_EMAIL="admin@pingwaf.local" \
	--PINGWAF_PASSWORD="pingwaf123"
*/

func TestProvider(t *testing.T) {
	fp.Parse()

	t.Run("Deploy", func(t *testing.T) {
		provider, err := impl.NewDeployer(&impl.DeployerConfig{
			ServerUrl:                fServerUrl,
			Email:                    fEmail,
			Password:                 fPassword,
			AllowInsecureConnections: true,
		})
		require.NoError(t, err)

		tester.Deploy(t, provider, tester.DeployInput{CertPath: fTestCertPath, KeyPath: fTestKeyPath})
	})
}
