package pluginhost_test

import (
	"encoding/json"
	"path/filepath"
	"slices"
	"testing"
	"time"

	"ganigeorgiev.com/pocketbase/dbx"
	"ganigeorgiev.com/pocketbase/pocketbase/core"

	"github.com/certimate-go/certimate/internal/pluginhost"
	"github.com/certimate-go/certimate/internal/repository"
	"github.com/certimate-go/certimate/pkg/plugin"
)

func TestE2E_PluginMarketCollectionsUpgrade(t *testing.T) {
	state := t.TempDir()
	source, err := plugin.ParseMarketSource("https://github.com/" + fixtureRepoA)
	if err != nil {
		t.Fatal(err)
	}
	const provider = "legacy-cache-fixture"
	seedLegacyMarket(t, filepath.Join(state, "db"), source, provider)

	client, _ := startMarketFixture(t, state)
	api := client.login(fixtureEmail)
	var sources []pluginhost.MarketSourceStatus
	api.market("GET", "/sources", nil, 0, "", &sources)
	if !slices.ContainsFunc(sources, func(item pluginhost.MarketSourceStatus) bool { return item.MarketSource == source }) {
		t.Fatalf("missing migrated source: %+v", sources)
	}
	for _, collection := range []string{"plugin_market_sources", "plugin_market_cache"} {
		if status := api.request("GET", "/api/collections/"+collection+"/records", nil, nil); status != 200 {
			t.Fatalf("PocketBase collection %s returned HTTP %d", collection, status)
		}
		if status := client.request("GET", "/api/collections/"+collection+"/records", nil, nil); status != 401 && status != 403 && status != 404 {
			t.Fatalf("anonymous access to %s returned HTTP %d", collection, status)
		}
	}
	var page pluginhost.MarketPage
	api.market("GET", "?providerType="+provider+"&source="+source.ID, nil, 0, "", &page)
	if len(page.Items) != 1 || page.Items[0].ProviderType != provider || page.Items[0].Source != source {
		t.Fatalf("missing migrated cache entry: %+v", page.Items)
	}
}

func seedLegacyMarket(t *testing.T, dataDir string, source plugin.MarketSource, provider string) {
	t.Helper()
	pb := core.NewBaseApp(core.BaseAppConfig{DataDir: dataDir})
	if err := pb.Bootstrap(); err != nil {
		t.Fatal(err)
	}
	defer pb.ResetBootstrapState()
	var legacyMigrations core.MigrationsList
	for _, migration := range core.AppMigrations.Items() {
		if migration.File < "1794441600_plugin_market_cache.go" {
			legacyMigrations.Add(migration)
		}
	}
	legacyMigrations.Register(func(app core.App) error {
		_, err := app.DB().NewQuery(`CREATE TABLE plugin_market_cache (
			source TEXT NOT NULL,
			provider_type TEXT NOT NULL,
			payload TEXT NOT NULL,
			PRIMARY KEY (source, provider_type)
		) WITHOUT ROWID`).Execute()
		return err
	}, nil, "1794441600_plugin_market_cache.go")
	legacyMigrations.Register(func(app core.App) error {
		_, err := app.DB().NewQuery(`CREATE TABLE plugin_market_sources (
			id TEXT PRIMARY KEY NOT NULL,
			repository TEXT UNIQUE NOT NULL
		) WITHOUT ROWID`).Execute()
		return err
	}, nil, "1794555000_plugin_market_sources.go")
	if _, err := core.NewMigrationsRunner(pb, legacyMigrations).Up(); err != nil {
		t.Fatal(err)
	}
	if _, err := pb.DB().Insert("plugin_market_sources", dbx.Params{"id": source.ID, "repository": source.Repository}).Execute(); err != nil {
		t.Fatal(err)
	}
	manifest, err := json.Marshal(plugin.MarketManifest{Manifest: plugin.Manifest{ProviderType: provider, Capability: "notify", Version: "1.0.0"}})
	if err != nil {
		t.Fatal(err)
	}
	sync, err := json.Marshal(repository.PluginMarketSync{SyncedAt: time.Now(), ETag: `"legacy-cache"`})
	if err != nil {
		t.Fatal(err)
	}
	for key, payload := range map[string][]byte{provider: manifest, "": sync} {
		if _, err := pb.DB().Insert("plugin_market_cache", dbx.Params{
			"source": source.IndexURL(), "provider_type": key, "payload": string(payload),
		}).Execute(); err != nil {
			t.Fatal(err)
		}
	}
}
