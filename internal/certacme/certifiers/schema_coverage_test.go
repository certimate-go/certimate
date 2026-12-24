package certifiers

import (
	"testing"

	"github.com/certimate-go/certimate/internal/domain"
	"github.com/certimate-go/certimate/internal/providerschema"
)

func TestBuiltinsHaveFormSchemas(t *testing.T) {
	for name := range ACMEDns01Registries.(*registry[domain.ACMEDns01ProviderType]).factories {
		if !providerschema.Registries.Has(string(name), providerschema.CategoryApply) {
			t.Errorf("missing apply schema for %s", name)
		}
	}
	for name := range ACMEHttp01Registries.(*registry[domain.ACMEHttp01ProviderType]).factories {
		if !providerschema.Registries.Has(string(name), providerschema.CategoryApply) {
			t.Errorf("missing apply schema for %s", name)
		}
	}
}
