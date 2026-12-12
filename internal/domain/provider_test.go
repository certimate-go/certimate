package domain_test

import (
	"fmt"
	"testing"

	"github.com/stretchr/testify/assert"

	"github.com/certimate-go/certimate/internal/domain"
)

func TestACMEChallengeProviderTypeString(t *testing.T) {
	// 未注册的提供商会以 %v 格式化到错误信息中（如 certifiers 注册表），String() 不能发生无限递归。
	assert.Equal(t, "not-exists", domain.ACMEDns01ProviderType("not-exists").String())
	assert.Equal(t, "not-exists", domain.ACMEHttp01ProviderType("not-exists").String())
	assert.Equal(t, "provider 'not-exists' not registered", fmt.Sprintf("provider '%v' not registered", domain.ACMEDns01ProviderType("not-exists")))
	assert.Equal(t, "provider 'not-exists' not registered", fmt.Sprintf("provider '%v' not registered", domain.ACMEHttp01ProviderType("not-exists")))
}
