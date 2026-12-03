package migrations

import (
	"database/sql"
	"errors"

	"ganigeorgiev.com/pocketbase/pocketbase/core"
	m "ganigeorgiev.com/pocketbase/pocketbase/migrations"

	"github.com/certimate-go/certimate/internal/domain"
)

func init() {
	m.Register(func(app core.App) error {
		if err := migratePluginMarketSources(app); err != nil {
			return err
		}
		return migratePluginMarketCache(app)
	}, nil)
}

func migratePluginMarketSources(app core.App) error {
	if _, err := app.FindCollectionByNameOrId(domain.CollectionNamePluginMarketSources); !errors.Is(err, sql.ErrNoRows) {
		return err
	}

	collection := newPluginMarketSourcesCollection()
	var rows []struct {
		ID         string `db:"id"`
		Repository string `db:"repository"`
	}
	if err := app.DB().Select("id", "repository").From(collection.Name).All(&rows); err != nil {
		return err
	}
	if err := app.DeleteTable(collection.Name); err != nil {
		return err
	}
	if err := app.Save(collection); err != nil {
		return err
	}
	for _, row := range rows {
		record := core.NewRecord(collection)
		record.Set("sourceId", row.ID)
		record.Set("repository", row.Repository)
		if err := app.Save(record); err != nil {
			return err
		}
	}
	return nil
}

func migratePluginMarketCache(app core.App) error {
	if _, err := app.FindCollectionByNameOrId(domain.CollectionNamePluginMarketCache); !errors.Is(err, sql.ErrNoRows) {
		return err
	}

	collection := newPluginMarketCacheCollection()
	var rows []struct {
		Source       string `db:"source"`
		ProviderType string `db:"provider_type"`
		Payload      []byte `db:"payload"`
	}
	if err := app.DB().Select("source", "provider_type", "payload").From(collection.Name).All(&rows); err != nil {
		return err
	}
	if err := app.DeleteTable(collection.Name); err != nil {
		return err
	}
	if err := app.Save(collection); err != nil {
		return err
	}
	for _, row := range rows {
		record := core.NewRecord(collection)
		record.Set("source", row.Source)
		record.Set("providerType", row.ProviderType)
		record.Set("payload", row.Payload)
		if err := app.Save(record); err != nil {
			return err
		}
	}
	return nil
}
