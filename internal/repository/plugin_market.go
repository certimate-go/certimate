package repository

import (
	"context"
	"encoding/json"
	"time"

	"ganigeorgiev.com/pocketbase/dbx"
	"ganigeorgiev.com/pocketbase/pocketbase/core"

	"github.com/certimate-go/certimate/internal/domain"
	"github.com/certimate-go/certimate/pkg/plugin"
)

type PluginMarketSync struct {
	SyncedAt          time.Time
	ETag              string
	LastModified      string
	OfficialIndex     []byte                     `json:",omitempty"`
	OfficialMirror    string                     `json:",omitempty"`
	OfficialState     *plugin.OfficialIndexState `json:",omitempty"`
	OfficialExpiresAt time.Time                  `json:",omitzero"`
}

type PluginMarketCacheRepository struct {
	app core.App
}

func NewPluginMarketCacheRepository(app core.App) *PluginMarketCacheRepository {
	return &PluginMarketCacheRepository{app: app}
}

func (r *PluginMarketCacheRepository) Load(ctx context.Context, source string) ([]*plugin.MarketManifest, PluginMarketSync, error) {
	var sync PluginMarketSync
	collection, err := r.app.FindCollectionByNameOrId(domain.CollectionNamePluginMarketCache)
	if err != nil {
		return nil, sync, err
	}
	var records []*core.Record
	err = r.app.RecordQuery(collection).Where(dbx.HashExp{"source": source}).
		OrderBy("providerType").WithContext(ctx).All(&records)
	if err != nil || len(records) == 0 {
		return nil, sync, err
	}
	entries := make([]*plugin.MarketManifest, 0, len(records))
	for _, record := range records {
		payload := []byte(record.GetString("payload"))
		if record.GetString("providerType") == "" {
			if err := json.Unmarshal(payload, &sync); err != nil {
				return nil, sync, err
			}
			continue
		}
		var manifest plugin.MarketManifest
		if err := json.Unmarshal(payload, &manifest); err != nil {
			return nil, sync, err
		}
		entries = append(entries, &manifest)
	}
	return entries, sync, nil
}

func (r *PluginMarketCacheRepository) Save(ctx context.Context, source string, entries []*plugin.MarketManifest, sync PluginMarketSync) error {
	return r.app.RunInTransaction(func(tx core.App) error {
		collection, err := tx.FindCollectionByNameOrId(domain.CollectionNamePluginMarketCache)
		if err != nil {
			return err
		}
		filter := dbx.HashExp{"source": source}
		if entries == nil {
			filter["providerType"] = ""
		}
		var records []*core.Record
		if err := tx.RecordQuery(collection).Where(filter).WithContext(ctx).All(&records); err != nil {
			return err
		}
		syncRecord := core.NewRecord(collection)
		syncRecord.Set("source", source)
		for _, record := range records {
			if record.GetString("providerType") == "" {
				syncRecord = record
				continue
			}
			if err := tx.DeleteWithContext(ctx, record); err != nil {
				return err
			}
		}
		for _, entry := range entries {
			payload, err := json.Marshal(entry)
			if err != nil {
				return err
			}
			record := core.NewRecord(collection)
			record.Set("source", source)
			record.Set("providerType", entry.ProviderType)
			record.Set("payload", payload)
			if err := tx.SaveWithContext(ctx, record); err != nil {
				return err
			}
		}

		payload, err := json.Marshal(sync)
		if err != nil {
			return err
		}
		syncRecord.Set("payload", payload)
		return tx.SaveWithContext(ctx, syncRecord)
	})
}
