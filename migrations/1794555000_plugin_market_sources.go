package migrations

import (
	"ganigeorgiev.com/pocketbase/pocketbase/core"
	m "ganigeorgiev.com/pocketbase/pocketbase/migrations"

	"github.com/certimate-go/certimate/internal/domain"
)

func init() {
	m.Register(func(app core.App) error {
		return app.Save(newPluginMarketSourcesCollection())
	}, func(app core.App) error {
		collection, err := app.FindCollectionByNameOrId(domain.CollectionNamePluginMarketSources)
		if err != nil {
			return err
		}
		return app.Delete(collection)
	})
}

func newPluginMarketSourcesCollection() *core.Collection {
	collection := core.NewBaseCollection(domain.CollectionNamePluginMarketSources)
	collection.Fields.Add(
		&core.TextField{Name: "sourceId", Required: true},
		&core.TextField{Name: "repository", Required: true},
	)
	collection.AddIndex("idx_plugin_market_sources_source_id", true, "sourceId", "")
	collection.AddIndex("idx_plugin_market_sources_repository", true, "repository", "")
	return collection
}
