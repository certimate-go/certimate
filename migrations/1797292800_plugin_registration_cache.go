package migrations

import (
	"ganigeorgiev.com/pocketbase/pocketbase/core"
	m "ganigeorgiev.com/pocketbase/pocketbase/migrations"

	"github.com/certimate-go/certimate/internal/domain"
)

func init() {
	m.Register(func(app core.App) error {
		collection := core.NewBaseCollection(domain.CollectionNamePluginRegistrationCache)
		collection.Fields.Add(
			&core.TextField{Name: "providerType", Required: true},
			&core.TextField{Name: "payload", Required: true, Hidden: true, Max: 16 << 20},
		)
		collection.AddIndex("idx_plugin_registration_cache_provider", true, "providerType", "")
		return app.Save(collection)
	}, func(app core.App) error {
		collection, err := app.FindCollectionByNameOrId(domain.CollectionNamePluginRegistrationCache)
		if err != nil {
			return err
		}
		return app.Delete(collection)
	})
}
