//go:build tester

package ssh_test

import (
	"testing"

	"github.com/stretchr/testify/require"
	"golang.org/x/crypto/ssh/knownhosts"

	tester "github.com/certimate-go/certimate/pkg/core/deployer/providers-tester"
	impl "github.com/certimate-go/certimate/pkg/core/deployer/providers/ssh"
)

var (
	fp              = tester.InitArgs("SSH_")
	fTestCertPath   string
	fTestKeyPath    string
	fSshHost        string
	fSshPort        int64
	fKnownHosts     string
	fSshUsername    string
	fSshPassword    string
	fFilePathForCrt string
	fFilePathForKey string
)

func init() {
	fp.DefineString(&fTestCertPath, "TESTCERTPATH")
	fp.DefineString(&fTestKeyPath, "TESTKEYPATH")
	fp.DefineString(&fSshHost, "SSHHOST")
	fp.DefineInt64(&fSshPort, "SSHPORT")
	fp.DefineString(&fKnownHosts, "KNOWNHOSTS")
	fp.DefineString(&fSshUsername, "SSHUSERNAME")
	fp.DefineString(&fSshPassword, "SSHPASSWORD")
	fp.DefineString(&fFilePathForCrt, "FILEPATHFORCRT")
	fp.DefineString(&fFilePathForKey, "FILEPATHFORKEY")
}

/*
Shell command to run this test:

	go test -tags=tester -v ./ssh_test.go -args \
	--SSH_TESTCERTPATH="/path/to/your-test-cert.pem" \
	--SSH_TESTKEYPATH="/path/to/your-test-key.pem" \
	--SSH_SSHHOST="localhost" \
	--SSH_SSHPORT=22 \
	--SSH_KNOWNHOSTS="/path/to/verified/known_hosts" \
	--SSH_SSHUSERNAME="root" \
	--SSH_SSHPASSWORD="password" \
	--SSH_FILEPATHFORCRT="/path/to/your-output-cert.pem" \
	--SSH_FILEPATHFORKEY="/path/to/your-output-key.pem"
*/
func TestProvider(t *testing.T) {
	fp.Parse()

	t.Run("Deploy_PEM", func(t *testing.T) {
		verify, err := knownhosts.New(fKnownHosts)
		require.NoError(t, err)
		provider, err := impl.NewDeployer(&impl.DeployerConfig{
			ServerConfig: impl.ServerConfig{
				SshHost:            fSshHost,
				SshHostKeyCallback: verify,
				SshPort:            int32(fSshPort),
				SshUsername:        fSshUsername,
				SshPassword:        fSshPassword,
			},
			FileFormat:     impl.FILE_FORMAT_PEM,
			FilePathForCrt: fFilePathForCrt + ".pem",
			FilePathForKey: fFilePathForKey + ".pem",
		})
		require.NoError(t, err)

		tester.Deploy(t, provider, tester.DeployInput{CertPath: fTestCertPath, KeyPath: fTestKeyPath})
	})
}
