package repository

import (
	"bytes"
	"context"
	"testing"

	"ganigeorgiev.com/pocketbase/pocketbase/core"

	"github.com/certimate-go/certimate/internal/domain"
	_ "github.com/certimate-go/certimate/migrations"
)

func TestPluginRegistrationCachePersistence(t *testing.T) {
	dir := t.TempDir()
	open := func() *core.BaseApp {
		t.Helper()
		app := core.NewBaseApp(core.BaseAppConfig{DataDir: dir})
		if err := app.Bootstrap(); err != nil {
			t.Fatal(err)
		}
		t.Cleanup(func() { _ = app.ResetBootstrapState() })
		if err := app.RunAllMigrations(); err != nil {
			t.Fatal(err)
		}
		return app
	}

	ctx := context.Background()
	app := open()
	collection, err := app.FindCollectionByNameOrId(domain.CollectionNamePluginRegistrationCache)
	if err != nil {
		t.Fatal(err)
	}
	if collection.ListRule != nil || collection.ViewRule != nil || collection.CreateRule != nil || collection.UpdateRule != nil || collection.DeleteRule != nil {
		t.Fatal("plugin registration cache should be private")
	}

	cache := NewPluginRegistrationCacheRepository(app)
	if got, err := cache.Load(ctx, "alpha"); err != nil || got != nil {
		t.Fatalf("initial miss: %q, %v", got, err)
	}
	first := []byte(`{"name":"alpha","schema":{"title":"初版"}}`)
	latest := []byte(`{"schema":{"title":"更新"},"name":"alpha"}`)
	for _, payload := range [][]byte{first, latest} {
		if err := cache.Save(ctx, "alpha", payload); err != nil {
			t.Fatal(err)
		}
	}
	if err := cache.Save(ctx, "beta", first); err != nil {
		t.Fatal(err)
	}
	if err := app.ResetBootstrapState(); err != nil {
		t.Fatal(err)
	}
	cache = NewPluginRegistrationCacheRepository(open())
	if got, err := cache.Load(ctx, "alpha"); err != nil || !bytes.Equal(got, latest) {
		t.Fatalf("after restart: %q, %v", got, err)
	}
	for range 2 {
		if err := cache.Delete(ctx, "alpha"); err != nil {
			t.Fatal(err)
		}
	}
	if got, err := cache.Load(ctx, "alpha"); err != nil || got != nil {
		t.Fatalf("after deletion: %q, %v", got, err)
	}
	if got, err := cache.Load(ctx, "beta"); err != nil || !bytes.Equal(got, first) {
		t.Fatalf("unrelated plugin: %q, %v", got, err)
	}
}
