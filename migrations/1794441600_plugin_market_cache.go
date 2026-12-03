package migrations

import (
	"ganigeorgiev.com/pocketbase/pocketbase/core"
	m "ganigeorgiev.com/pocketbase/pocketbase/migrations"

	"github.com/certimate-go/certimate/internal/domain"
)

func init() {
	m.Register(func(app core.App) error {
		return app.Save(newPluginMarketCacheCollection())
	}, func(app core.App) error {
		collection, err := app.FindCollectionByNameOrId(domain.CollectionNamePluginMarketCache)
		if err != nil {
			return err
		}
		return app.Delete(collection)
	})
}

func newPluginMarketCacheCollection() *core.Collection {
	collection := core.NewBaseCollection(domain.CollectionNamePluginMarketCache)
	collection.Fields.Add(
		&core.TextField{Name: "source", Required: true},
		&core.TextField{Name: "providerType", Max: 16 << 20},
		&core.JSONField{Name: "payload", MaxSize: 128 << 20, Required: true},
	)
	collection.AddIndex("idx_plugin_market_cache_source_provider", true, "source, providerType", "")
	return collection
}
