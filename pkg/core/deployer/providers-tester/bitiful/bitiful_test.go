//go:build tester

package bitiful_test

import (
	"testing"

	"github.com/stretchr/testify/require"

	tester "github.com/certimate-go/certimate/pkg/core/deployer/providers-tester"
	impl "github.com/certimate-go/certimate/pkg/core/deployer/providers/bitiful"
)

var (
	fp               = tester.InitArgs("BITIFUL_")
	fTestCertPath    string
	fTestKeyPath     string
	fApiToken        string
	fCertificateName string
)

func init() {
	fp.DefineString(&fTestCertPath, "TESTCERTPATH")
	fp.DefineString(&fTestKeyPath, "TESTKEYPATH")
	fp.DefineString(&fApiToken, "APITOKEN")
	fp.DefineString(&fCertificateName, "CERTIFICATENAME")
}

/*
Shell command to run this test:

	go test -tags=tester -v ./bitiful_test.go -args \
	--BITIFUL_TESTCERTPATH="/path/to/your-test-cert.pem" \
	--BITIFUL_TESTKEYPATH="/path/to/your-test-key.pem" \
	--BITIFUL_APITOKEN="your-api-token" \
	--BITIFUL_CERTIFICATENAME="your-existing-cert-name"
*/
func TestProvider(t *testing.T) {
	fp.Parse()

	t.Run("Deploy", func(t *testing.T) {
		provider, err := impl.NewDeployer(&impl.DeployerConfig{
			ApiToken:        fApiToken,
			CertificateName: fCertificateName,
		})
		require.NoError(t, err)

		tester.Deploy(t, provider, tester.DeployInput{CertPath: fTestCertPath, KeyPath: fTestKeyPath})
	})
}
