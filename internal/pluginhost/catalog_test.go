package pluginhost

import (
	"testing"

	"github.com/certimate-go/certimate/internal/certmgmt/deployers"
	"github.com/certimate-go/certimate/internal/certmgmt/purgers"
	"github.com/certimate-go/certimate/internal/domain"
	"github.com/certimate-go/certimate/pkg/plugin"
)

func TestCatalog_PublishedEntriesAreSortedAndIncludeTranslations(t *testing.T) {
	catalog := NewCatalog()
	t.Cleanup(catalog.Close)
	for _, entry := range []*CatalogEntry{
		{ProviderType: "catalog-entry-b"},
		{ProviderType: "catalog-entry-a", I18n: map[string]map[string]string{"zh": {"plugin.demo.name": "示例"}}},
	} {
		factory := &pluginPurgerFactory{}
		if err := catalog.publish(&registeredPlugin{
			source:     &plugin.DiscoveredPlugin{Manifest: &plugin.Manifest{ProviderType: entry.ProviderType, Capability: plugin.CapabilityPurge}},
			capability: plugin.CapabilityPurge,
			factory:    factory,
			newPurger:  factory.new,
			entry:      entry,
		}); err != nil {
			t.Fatal(err)
		}
	}
	got := catalog.Entries()
	if len(got) != 2 {
		t.Fatalf("expected 2 entries, got %d", len(got))
	}
	if got[0].ProviderType != "catalog-entry-a" || got[1].ProviderType != "catalog-entry-b" {
		t.Fatalf("entries not sorted by type: %+v", got)
	}
	if got[0].I18n["zh"]["plugin.demo.name"] != "示例" || len(got[1].I18n) != 0 {
		t.Fatalf("unexpected translations in catalog entries: %+v", got)
	}
}

func TestCatalog_PurgeFactoryRegistersAndUnregisters(t *testing.T) {
	const name = "catalog-purge-test"
	catalog := NewCatalog()
	t.Cleanup(catalog.Close)
	factory := &pluginPurgerFactory{}
	p := &registeredPlugin{
		source:     &plugin.DiscoveredPlugin{Manifest: &plugin.Manifest{ProviderType: name, Capability: plugin.CapabilityPurge}},
		capability: plugin.CapabilityPurge,
		factory:    factory,
		newPurger:  factory.new,
		entry:      &CatalogEntry{ProviderType: name},
	}
	if err := catalog.publish(p); err != nil {
		t.Fatal(err)
	}
	if _, err := purgers.Registries.Get(domain.PurgeProviderType(name)); err != nil {
		t.Fatalf("purge factory not registered: %v", err)
	}
	if _, err := deployers.Registries.Get(domain.DeploymentProviderType(name)); err == nil {
		t.Fatal("purge plugin must not register as deployer")
	}
	catalog.unregister(name)
	if _, err := purgers.Registries.Get(domain.PurgeProviderType(name)); err == nil {
		t.Fatal("purge factory survived unregister")
	}
}
