package pluginhost

import (
	"bytes"
	"context"
	"log/slog"
	"os"
	"path/filepath"
	"testing"

	"github.com/certimate-go/certimate/internal/accesscheck"
	"github.com/certimate-go/certimate/internal/domain/dtos"
	"github.com/certimate-go/certimate/internal/providerschema"
	"github.com/certimate-go/certimate/pkg/plugin"
)

type memoryRegistrationCache map[string][]byte

func (m memoryRegistrationCache) Load(_ context.Context, name string) ([]byte, error) {
	if m == nil {
		return nil, os.ErrPermission
	}
	return m[name], nil
}

func (m memoryRegistrationCache) Save(_ context.Context, name string, data []byte) error {
	if m == nil {
		return os.ErrPermission
	}
	m[name] = data
	return nil
}

func (m memoryRegistrationCache) Delete(_ context.Context, name string) error {
	delete(m, name)
	return nil
}

func TestRegistrationCacheManualPlugin(t *testing.T) {
	const provider = "registration-manual"
	const access = provider + "-access"
	ctx := context.Background()
	starts := filepath.Join(t.TempDir(), "starts.log")
	root := t.TempDir()
	dir := filepath.Join(root, provider)
	fixture := map[string]any{
		"providerType": provider, "accessProviderType": access, "schemaRevision": "one", "startupLog": starts,
	}
	writeAccessCheckFixtureDir(t, dir, fixture, buildAccessCheckFixture(t))
	cache := memoryRegistrationCache{}
	cfg := plugin.PluginConfig{PluginDir: root}
	scan := func() *Catalog {
		t.Helper()
		catalog, errs := ScanAndRegisterWithCache(ctx, cfg, slog.Default(), cache)
		t.Cleanup(catalog.Close)
		if len(errs) != 0 || len(catalog.Entries()) != 1 {
			t.Fatalf("plugin failed to register: %v, entries: %+v", errs, catalog.Entries())
		}
		return catalog
	}
	checkStarts := func(want string) {
		t.Helper()
		got, err := os.ReadFile(starts)
		if err != nil || string(got) != want {
			t.Fatalf("plugin starts: got %q (%v), want %q", got, err, want)
		}
		if err := os.Truncate(starts, 0); err != nil {
			t.Fatal(err)
		}
	}

	scan().Close()
	warm := scan()
	checkStarts("one\n")
	if _, ok := providerschema.Envelopes.GetEnvelope(provider); !ok {
		t.Fatal("missing restored schema")
	}

	path := filepath.Join(dir, "fixture.json")
	info, err := os.Stat(path)
	if err != nil {
		t.Fatal(err)
	}
	fixture["schemaRevision"] = "two"
	writeJSONFile(t, path, fixture)
	if err := os.Chtimes(path, info.ModTime(), info.ModTime()); err != nil {
		t.Fatal(err)
	}
	// Calling the restored checker must run the original immutable snapshot.
	resp, err := accesscheck.NewService(nil).Test(ctx, "tester", draftTestReq(access, map[string]any{"url": "https://example.com", "token": "test"}))
	if err != nil || resp.Status != dtos.AccessTestStatusPassed {
		t.Fatalf("restored check failed: %+v, %v", resp, err)
	}
	checkStarts("one\n")
	warm.Close()

	changed := scan()
	if got := changed.Entries()[0].I18n["en"]["plugin.e2e.token"]; got != "Token two" {
		t.Fatalf("same-size edit with original mtime returned stale schema: %q", got)
	}
	changed.Close()
	checkStarts("two\n")

	cache[provider] = bytes.Replace(cache[provider], []byte("Token two"), []byte("Token bad"), 1)
	scan().Close()
	scan().Close()
	checkStarts("two\n")

	cfg.CoreVersion = "0.4.40"
	reloaded := scan()
	checkStarts("two\n")

	fixture["schemaRevision"] = "three"
	writeJSONFile(t, path, fixture)
	reloader := NewReloader(cfg, reloaded, slog.Default())
	if result := reloader.ReloadNow(ctx); len(result.Changed) != 1 || len(result.Errors) != 0 {
		t.Fatalf("reload failed: %+v", result)
	}
	reloader.Close()
	scan().Close()
	checkStarts("three\n")

	cache = nil
	scan().Close()
	checkStarts("three\n")
}
