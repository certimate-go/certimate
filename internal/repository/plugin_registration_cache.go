package repository

import (
	"context"
	"database/sql"
	"errors"

	"ganigeorgiev.com/pocketbase/dbx"
	"ganigeorgiev.com/pocketbase/pocketbase/core"

	"github.com/certimate-go/certimate/internal/domain"
)

type PluginRegistrationCacheRepository struct{ app core.App }

func NewPluginRegistrationCacheRepository(app core.App) *PluginRegistrationCacheRepository {
	return &PluginRegistrationCacheRepository{app: app}
}

func pluginRegistrationRecord(ctx context.Context, app core.App, providerType string) (*core.Record, error) {
	collection, err := app.FindCollectionByNameOrId(domain.CollectionNamePluginRegistrationCache)
	if err != nil {
		return nil, err
	}
	var record core.Record
	err = app.RecordQuery(collection).Where(dbx.HashExp{"providerType": providerType}).WithContext(ctx).Limit(1).One(&record)
	if errors.Is(err, sql.ErrNoRows) {
		fresh := core.NewRecord(collection)
		fresh.Set("providerType", providerType)
		return fresh, nil
	}
	return &record, err
}

func (r *PluginRegistrationCacheRepository) Load(ctx context.Context, providerType string) ([]byte, error) {
	record, err := pluginRegistrationRecord(ctx, r.app, providerType)
	if err != nil || record.IsNew() {
		return nil, err
	}
	return []byte(record.GetString("payload")), nil
}

func (r *PluginRegistrationCacheRepository) Save(ctx context.Context, providerType string, payload []byte) error {
	return r.app.RunInTransaction(func(tx core.App) error {
		record, err := pluginRegistrationRecord(ctx, tx, providerType)
		if err != nil {
			return err
		}
		record.Set("payload", string(payload))
		return tx.SaveWithContext(ctx, record)
	})
}

func (r *PluginRegistrationCacheRepository) Delete(ctx context.Context, providerType string) error {
	record, err := pluginRegistrationRecord(ctx, r.app, providerType)
	if err != nil || record.IsNew() {
		return err
	}
	return r.app.DeleteWithContext(ctx, record)
}
