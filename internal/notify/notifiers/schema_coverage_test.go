package notifiers

import (
	"testing"

	"github.com/certimate-go/certimate/internal/domain"
	"github.com/certimate-go/certimate/internal/providerschema"
)

func TestBuiltinsHaveFormSchemas(t *testing.T) {
	for name := range Registries.(*registry[domain.NotificationProviderType]).factories {
		if !providerschema.Registries.Has(string(name), providerschema.CategoryNotify) {
			t.Errorf("missing notify schema for %s", name)
		}
	}
}
