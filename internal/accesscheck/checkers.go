package accesscheck

import (
	"github.com/certimate-go/certimate/internal/repository"
	xssh "github.com/certimate-go/certimate/internal/tools/ssh"
	"github.com/certimate-go/certimate/pkg/core"

	acmecaimpl "github.com/certimate-go/certimate/pkg/core/accesschecker/providers/acmeca"

	actalissslimpl "github.com/certimate-go/certimate/pkg/core/accesschecker/providers/actalisssl"

	aliyunimpl "github.com/certimate-go/certimate/pkg/core/accesschecker/providers/aliyun"

	awsimpl "github.com/certimate-go/certimate/pkg/core/accesschecker/providers/aws"
	azureimpl "github.com/certimate-go/certimate/pkg/core/accesschecker/providers/azure"

	cfimpl "github.com/certimate-go/certimate/pkg/core/accesschecker/providers/cloudflare"

	digicertimpl "github.com/certimate-go/certimate/pkg/core/accesschecker/providers/digicert"

	ftpimpl "github.com/certimate-go/certimate/pkg/core/accesschecker/providers/ftp"

	globalsignatlasimpl "github.com/certimate-go/certimate/pkg/core/accesschecker/providers/globalsignatlas"

	googletrustservicesimpl "github.com/certimate-go/certimate/pkg/core/accesschecker/providers/googletrustservices"

	litesslimpl "github.com/certimate-go/certimate/pkg/core/accesschecker/providers/litessl"

	s3impl "github.com/certimate-go/certimate/pkg/core/accesschecker/providers/s3"
	sectigoimpl "github.com/certimate-go/certimate/pkg/core/accesschecker/providers/sectigo"

	sshimpl "github.com/certimate-go/certimate/pkg/core/accesschecker/providers/ssh"
	sslcomimpl "github.com/certimate-go/certimate/pkg/core/accesschecker/providers/sslcom"

	tencentcloudimpl "github.com/certimate-go/certimate/pkg/core/accesschecker/providers/tencentcloud"

	webhookimpl "github.com/certimate-go/certimate/pkg/core/accesschecker/providers/webhook"

	zerosslimpl "github.com/certimate-go/certimate/pkg/core/accesschecker/providers/zerossl"
)

func init() {
	// Do not initialize PocketBase before the application has set its data directory.
	registerCoreChecker(sshimpl.NewWithHostKeyRepository(func() xssh.HostKeyRepository {
		return repository.NewSSHHostKeyRepository()
	}))
	registerCoreChecker(cfimpl.New())
	registerCoreChecker(ftpimpl.New())
	registerCoreChecker(s3impl.New())
	registerCoreChecker(webhookimpl.New())
	registerCoreChecker(aliyunimpl.New())
	registerCoreChecker(tencentcloudimpl.New())
	registerCoreChecker(awsimpl.New())
	registerCoreChecker(azureimpl.New())
	registerCoreChecker(acmecaimpl.New())
	registerCoreChecker(actalissslimpl.New())
	registerCoreChecker(digicertimpl.New())
	registerCoreChecker(globalsignatlasimpl.New())
	registerCoreChecker(googletrustservicesimpl.New())
	registerCoreChecker(litesslimpl.New())
	registerCoreChecker(sectigoimpl.New())
	registerCoreChecker(sslcomimpl.New())
	registerCoreChecker(zerosslimpl.New())
}

func registerCoreChecker(checker core.AccessChecker) {
	if err := DefaultRegistry().Register(&Registration{
		Source:  SourceCore,
		Checker: checker,
	}); err != nil {
		panic(err)
	}
}
