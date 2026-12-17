package repository

import (
	"context"
	"database/sql"
	"errors"

	"ganigeorgiev.com/pocketbase/dbx"
	"ganigeorgiev.com/pocketbase/pocketbase/core"

	"github.com/certimate-go/certimate/internal/domain"
	"github.com/certimate-go/certimate/pkg/plugin"
)

type PluginMarketSourceRepository struct{ app core.App }

func NewPluginMarketSourceRepository(app core.App) *PluginMarketSourceRepository {
	return &PluginMarketSourceRepository{app: app}
}

func (r *PluginMarketSourceRepository) List(ctx context.Context) ([]plugin.MarketSource, error) {
	collection, err := r.app.FindCollectionByNameOrId(domain.CollectionNamePluginMarketSources)
	if err != nil {
		return nil, err
	}
	var records []*core.Record
	if err := r.app.RecordQuery(collection).OrderBy("sourceId").WithContext(ctx).All(&records); err != nil {
		return nil, err
	}
	result := make([]plugin.MarketSource, 0, len(records))
	for _, record := range records {
		result = append(result, plugin.MarketSource{
			ID: record.GetString("sourceId"), Repository: record.GetString("repository"),
		})
	}
	return result, nil
}

func (r *PluginMarketSourceRepository) Add(ctx context.Context, source plugin.MarketSource) error {
	collection, err := r.app.FindCollectionByNameOrId(domain.CollectionNamePluginMarketSources)
	if err != nil {
		return err
	}
	record := core.NewRecord(collection)
	record.Set("sourceId", source.ID)
	record.Set("repository", source.Repository)
	return r.app.SaveWithContext(ctx, record)
}

func (r *PluginMarketSourceRepository) Remove(ctx context.Context, id string) error {
	return r.app.RunInTransaction(func(tx core.App) error {
		collection, err := tx.FindCollectionByNameOrId(domain.CollectionNamePluginMarketSources)
		if err != nil {
			return err
		}
		var record core.Record
		err = tx.RecordQuery(collection).Where(dbx.HashExp{"sourceId": id}).WithContext(ctx).Limit(1).One(&record)
		if errors.Is(err, sql.ErrNoRows) {
			return nil
		}
		if err != nil {
			return err
		}
		return tx.DeleteWithContext(ctx, &record)
	})
}
