package e2e_test

import (
	"archive/zip"
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"sync"
	"testing"
	"time"

	"ganigeorgiev.com/pocketbase/pocketbase/core"

	"github.com/certimate-go/certimate/internal/certmgmt/deployers"
	"github.com/certimate-go/certimate/internal/domain"
	"github.com/certimate-go/certimate/internal/pluginhost"
	"github.com/certimate-go/certimate/internal/providerschema"
	"github.com/certimate-go/certimate/internal/repository"
	"github.com/certimate-go/certimate/internal/testutil/markettest"
	"github.com/certimate-go/certimate/pkg/plugin"
)

type marketReleaseFixture struct {
	manifest   plugin.MarketManifest
	archive    []byte
	marketIcon []byte
}

func buildMarketRelease(t *testing.T, providerType, version, bootstrapError string) marketReleaseFixture {
	t.Helper()
	return buildMarketReleaseShared(t, providerType, providerType+"-access", version, bootstrapError, false)
}

func buildMarketReleaseShared(t *testing.T, providerType, accessType, version, bootstrapError string, omitAccessSchema bool) marketReleaseFixture {
	t.Helper()
	return buildMarketReleaseCapability(t, providerType, accessType, version, bootstrapError, omitAccessSchema, plugin.CapabilityDeploy)
}

func buildMarketReleaseCapability(t *testing.T, providerType, accessType, version, bootstrapError string, omitAccessSchema bool, capability string, aliases ...string) marketReleaseFixture {
	t.Helper()
	binary, err := os.ReadFile(buildPilot(t))
	if err != nil {
		t.Fatal(err)
	}
	manifest := plugin.Manifest{
		ProviderType: providerType, AccessProviderType: accessType, Version: version,
		Capability: capability, ProviderAliases: aliases,
		Binary: "webhook-deployer", ProtocolVersion: plugin.ProtocolVersion,
	}
	packed := manifest
	packed.OS, packed.Arch = runtime.GOOS, runtime.GOARCH
	packed.SHA256 = fmt.Sprintf("%x", sha256.Sum256(binary))
	manifestJSON, err := json.Marshal(packed)
	if err != nil {
		t.Fatal(err)
	}
	fixture := map[string]any{
		"providerType": providerType, "accessProviderType": accessType, "capability": capability,
		"schemaRevision": version, "bootstrapError": bootstrapError,
		"accessField": "token-" + version, "deployField": "message-" + version,
	}
	if omitAccessSchema {
		fixture["omitAccessSchema"] = true
	}
	configJSON, err := json.Marshal(fixture)
	if err != nil {
		t.Fatal(err)
	}
	var buffer bytes.Buffer
	writer := zip.NewWriter(&buffer)
	for _, entry := range []struct {
		name string
		data []byte
	}{
		{manifest.Binary, binary}, {"manifest.json", manifestJSON}, {"fixture.json", configJSON},
	} {
		header := &zip.FileHeader{Name: entry.name, Method: zip.Deflate}
		header.SetMode(0o644)
		output, err := writer.CreateHeader(header)
		if err != nil {
			t.Fatal(err)
		}
		if _, err := output.Write(entry.data); err != nil {
			t.Fatal(err)
		}
	}
	if err := writer.Close(); err != nil {
		t.Fatal(err)
	}
	archive := buffer.Bytes()
	sum := sha256.Sum256(archive)
	key := plugin.AssetKey(runtime.GOOS, runtime.GOARCH)
	return marketReleaseFixture{
		manifest: plugin.MarketManifest{Manifest: manifest, Release: &plugin.Release{
			Repo: "certimate-go/plugins", Tag: providerType + "/v" + version,
			Assets: map[string]string{key: "plugin.zip"}, Checksums: map[string]string{key: hex.EncodeToString(sum[:])},
		}},
		archive: archive,
	}
}

func marketJobResult(t *testing.T, job *pluginhost.InstallJob) pluginhost.JobStatus {
	t.Helper()
	deadline := time.NewTimer(20 * time.Second)
	defer deadline.Stop()
	ticker := time.NewTicker(5 * time.Millisecond)
	defer ticker.Stop()
	for {
		status := job.Status()
		if status.State.Terminal() {
			return status
		}
		select {
		case <-deadline.C:
			t.Fatalf("market job did not finish: %+v", status)
		case <-ticker.C:
		}
	}
}

func newLifecycleMarket(t *testing.T, root string, server *httptest.Server) (*pluginhost.MarketService, plugin.MarketSource) {
	t.Helper()
	ctx := t.Context()
	pb := core.NewBaseApp(core.BaseAppConfig{DataDir: t.TempDir()})
	if err := pb.Bootstrap(); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = pb.ResetBootstrapState() })
	if err := pb.RunAllMigrations(); err != nil {
		t.Fatal(err)
	}
	source, err := plugin.ParseMarketSource("https://github.com/fixture/markets")
	if err != nil {
		t.Fatal(err)
	}
	sources := repository.NewPluginMarketSourceRepository(pb)
	if err := sources.Add(ctx, source); err != nil {
		t.Fatal(err)
	}
	indexBase := strings.TrimSuffix(source.IndexURL(), "index.json")
	transport := fixtureTransport(func(req *http.Request) (*http.Response, error) {
		path, ok := strings.CutPrefix(req.URL.String(), indexBase)
		if !ok {
			return nil, fmt.Errorf("unexpected fixture catalog URL %s", req.URL)
		}
		request, err := http.NewRequestWithContext(req.Context(), req.Method, server.URL+"/"+path, nil)
		if err != nil {
			return nil, err
		}
		request.Header = req.Header.Clone()
		return server.Client().Transport.RoundTrip(request)
	})
	return pluginhost.NewMarketService(pluginhost.MarketConfig{
		Sources: sources, PluginDir: root, CatalogTransport: transport,
		DownloadMirror: server.URL, CacheTTL: time.Nanosecond,
	}), source
}

func TestE2E_MarketInstallUpgradeRollbackAndDelete(t *testing.T) {
	const providerType = "e2e-market-lifecycle"
	release := buildMarketRelease(t, providerType, "1.0.0", "")
	var releaseMu sync.RWMutex
	results := make(chan webhookResult, 5)
	server := httptest.NewServer(markettest.WithReleaseDetails(http.HandlerFunc(func(w http.ResponseWriter, req *http.Request) {
		if req.URL.Path == "/deploy" {
			var result webhookResult
			if err := json.NewDecoder(req.Body).Decode(&result); err != nil {
				t.Error(err)
				w.WriteHeader(400)
				return
			}
			results <- result
			return
		}
		releaseMu.RLock()
		defer releaseMu.RUnlock()
		if req.URL.Path == "/index.json" {
			if err := json.NewEncoder(w).Encode(map[string]any{"plugins": []plugin.MarketManifest{release.manifest}}); err != nil {
				t.Error(err)
			}
			return
		}
		if strings.Contains(req.URL.Path, "/releases/download/") {
			_, _ = w.Write(release.archive)
			return
		}
		w.WriteHeader(http.StatusNotFound)
	})))
	defer server.Close()
	root := t.TempDir()
	catalog := pluginhost.NewCatalog()
	t.Cleanup(catalog.Close)
	previousReloader := pluginhost.GlobalReloader()
	pluginhost.SetGlobalReloader(pluginhost.NewReloader(plugin.PluginConfig{PluginDir: root, CoreVersion: "0.4.28"}, catalog, slog.Default()))
	t.Cleanup(func() { pluginhost.SetGlobalReloader(previousReloader) })
	market, fixtureSource := newLifecycleMarket(t, root, server)
	job, err := market.Install(context.Background(), providerType, fixtureSource.ID)
	if err != nil {
		t.Fatal(err)
	}
	if status := marketJobResult(t, job); status.State != pluginhost.JobInstalled {
		t.Fatalf("installation failed: %+v", status)
	}
	if _, err := os.Stat(filepath.Join(root, providerType, "webhook-deployer")); !os.IsNotExist(err) {
		t.Fatalf("active plugin binary should live only in its version directory: %v", err)
	}
	oldFactory, err := deployers.Registries.Get(domain.DeploymentProviderType(providerType))
	if err != nil {
		t.Fatal(err)
	}
	if result := deployFixture(t, oldFactory, server.URL+"/deploy", results); result.Version != "1.0.0" {
		t.Fatalf("wrong installed version: %+v", result)
	}
	originalDir, err := plugin.ResolvePluginDir(filepath.Join(root, providerType))
	if err != nil {
		t.Fatal(err)
	}
	originalFiles := make(map[string][sha256.Size]byte)
	for _, name := range []string{"manifest.json", "fixture.json", "webhook-deployer", ".market.json"} {
		data, err := os.ReadFile(filepath.Join(originalDir, name))
		if err != nil {
			t.Fatal(err)
		}
		originalFiles[name] = sha256.Sum256(data)
	}
	schemas := providerschema.NewProviderSchemaService(repository.NewProviderSchemaRepository())
	originalCatalog, err := json.Marshal(catalog.Entries())
	if err != nil {
		t.Fatal(err)
	}
	broken := buildMarketRelease(t, providerType, "2.0.0", "release fails bootstrap")
	releaseMu.Lock()
	release = broken
	releaseMu.Unlock()
	update, err := market.Update(context.Background(), providerType)
	if err != nil {
		t.Fatal(err)
	}
	if status := marketJobResult(t, update); status.State != pluginhost.JobFailed || status.Error == "" {
		t.Fatalf("broken release update: %+v", status)
	}
	for name, originalSum := range originalFiles {
		data, err := os.ReadFile(filepath.Join(originalDir, name))
		if err != nil || sha256.Sum256(data) != originalSum {
			t.Fatalf("failed update changed installed %s: %v", name, err)
		}
	}
	if after, err := plugin.ResolvePluginDir(filepath.Join(root, providerType)); err != nil || after != originalDir {
		t.Fatalf("failed update changed selected version: %s %v", after, err)
	}
	afterFailure, err := json.Marshal(catalog.Entries())
	if err != nil || !bytes.Equal(originalCatalog, afterFailure) {
		t.Fatalf("failed update changed catalog: %s %v", afterFailure, err)
	}
	preservedSchema, err := schemas.GetByProviderType(context.Background(), providerType+"-access", providerschema.CategoryAccess)
	if err != nil || !hasColumn(preservedSchema, "token-1.0.0") || hasColumn(preservedSchema, "token-2.0.0") {
		t.Fatalf("failed update changed access schema: %+v %v", preservedSchema, err)
	}
	metadata, err := plugin.ReadMarketMeta(root, providerType)
	if err != nil || metadata == nil || metadata.InstalledVersion != "1.0.0" || metadata.Origin() != fixtureSource {
		t.Fatalf("failed update changed installed version: %+v %v", metadata, err)
	}
	retained, err := deployers.Registries.Get(domain.DeploymentProviderType(providerType))
	if err != nil {
		t.Fatal(err)
	}
	if result := deployFixture(t, retained, server.URL+"/deploy", results); result.Version != "1.0.0" {
		t.Fatalf("failed update replaced working deployment: %+v", result)
	}
	valid := buildMarketRelease(t, providerType, "2.0.0", "")
	releaseMu.Lock()
	release = valid
	releaseMu.Unlock()
	update, err = market.Update(context.Background(), providerType)
	if err != nil {
		t.Fatal(err)
	}
	if status := marketJobResult(t, update); status.State != pluginhost.JobInstalled || status.Result == nil || len(status.Result.Errors) != 0 {
		t.Fatalf("valid update failed: %+v", status)
	}
	updatedDir, err := plugin.ResolvePluginDir(filepath.Join(root, providerType))
	if err != nil || updatedDir == originalDir {
		t.Fatalf("successful update did not switch version: %s %v", updatedDir, err)
	}
	updated, err := deployers.Registries.Get(domain.DeploymentProviderType(providerType))
	if err != nil {
		t.Fatal(err)
	}
	if result := deployFixture(t, updated, server.URL+"/deploy", results); result.Version != "2.0.0" {
		t.Fatalf("updated binary did not deploy: %+v", result)
	}
	access, err := schemas.GetByProviderType(context.Background(), providerType+"-access", providerschema.CategoryAccess)
	if err != nil || !hasColumn(access, "token-2.0.0") || hasColumn(access, "token-1.0.0") {
		t.Fatalf("updated access schema stale: %+v %v", access, err)
	}
	if _, err := market.Delete(context.Background(), providerType); err != nil {
		t.Fatal(err)
	}
	if _, err := os.Stat(filepath.Join(root, providerType)); !os.IsNotExist(err) {
		t.Fatalf("deleted plugin directory remains: %v", err)
	}
	if _, err := deployers.Registries.Get(domain.DeploymentProviderType(providerType)); err == nil {
		t.Fatal("deleted provider remains available for new work")
	}
	if len(catalog.Entries()) != 0 {
		t.Fatalf("deleted plugin remains in catalog: %+v", catalog.Entries())
	}
	if _, ok := providerschema.Envelopes.GetEnvelope(providerType+"-access", providerschema.CategoryAccess); ok {
		t.Fatal("deleted plugin access schema remains")
	}
	if result := deployFixture(t, oldFactory, server.URL+"/deploy", results); result.Version != "1.0.0" {
		t.Fatalf("previously acquired factory lost its deployment version: %+v", result)
	}
	deadline := time.Now().Add(5 * time.Second)
	for time.Now().Before(deadline) {
		runtime.GC()
		_, oldErr := os.Stat(originalDir)
		_, newErr := os.Stat(updatedDir)
		if os.IsNotExist(oldErr) && os.IsNotExist(newErr) {
			return
		}
		time.Sleep(10 * time.Millisecond)
	}
	t.Fatal("deleted versions were not collected after their last use")
}

func TestE2E_MarketDeleteRefusedWhileAccessReuserInstalled(t *testing.T) {
	const ownerType = "e2e-market-access-owner"
	const reuserType = "e2e-market-access-reuser"
	const sharedAccess = "e2e-market-shared-access"
	ownerRelease := buildMarketReleaseShared(t, ownerType, sharedAccess, "1.0.0", "", false)
	reuserRelease := buildMarketReleaseShared(t, reuserType, sharedAccess, "1.0.0", "", true)
	server := httptest.NewServer(markettest.WithReleaseDetails(http.HandlerFunc(func(w http.ResponseWriter, req *http.Request) {
		if req.URL.Path == "/index.json" {
			if err := json.NewEncoder(w).Encode(map[string]any{"plugins": []plugin.MarketManifest{ownerRelease.manifest, reuserRelease.manifest}}); err != nil {
				t.Error(err)
			}
			return
		}
		if strings.Contains(req.URL.Path, ownerType) {
			_, _ = w.Write(ownerRelease.archive)
			return
		}
		if strings.Contains(req.URL.Path, reuserType) {
			_, _ = w.Write(reuserRelease.archive)
			return
		}
		w.WriteHeader(http.StatusNotFound)
	})))
	defer server.Close()
	root := t.TempDir()
	catalog := pluginhost.NewCatalog()
	t.Cleanup(catalog.Close)
	previous := pluginhost.GlobalReloader()
	pluginhost.SetGlobalReloader(pluginhost.NewReloader(plugin.PluginConfig{PluginDir: root, CoreVersion: "0.4.28"}, catalog, slog.Default()))
	t.Cleanup(func() { pluginhost.SetGlobalReloader(previous) })
	market, source := newLifecycleMarket(t, root, server)

	if job, err := market.Install(context.Background(), reuserType, source.ID); err != nil {
		t.Fatal(err)
	} else if status := marketJobResult(t, job); status.State != pluginhost.JobFailed || !strings.Contains(status.Error, sharedAccess) {
		t.Fatalf("reuser install before owner must fail naming the access type: %+v", status)
	}

	ownerJob, err := market.Install(context.Background(), ownerType, source.ID)
	if err != nil {
		t.Fatal(err)
	}
	if status := marketJobResult(t, ownerJob); status.State != pluginhost.JobInstalled {
		t.Fatalf("owner install failed: %+v", status)
	}
	reuserJob, err := market.Install(context.Background(), reuserType, source.ID)
	if err != nil {
		t.Fatal(err)
	}
	if status := marketJobResult(t, reuserJob); status.State != pluginhost.JobInstalled {
		t.Fatalf("reuser install after owner failed: %+v", status)
	}

	_, err = market.Delete(context.Background(), ownerType)
	var dependency *pluginhost.AccessOwnerInUseError
	if !errors.As(err, &dependency) || !errors.Is(err, pluginhost.ErrAccessOwnerInUse) {
		t.Fatalf("expected structured dependency error, got %v", err)
	}
	if dependency.ProviderType != ownerType || dependency.AccessType != sharedAccess || len(dependency.Dependents) != 1 || dependency.Dependents[0] != reuserType {
		t.Fatalf("incorrect dependency details: %+v", dependency)
	}
	if !strings.Contains(err.Error(), reuserType) || !strings.Contains(err.Error(), sharedAccess) {
		t.Fatalf("refusal must name reuser and access type: %v", err)
	}
	if _, err := os.Stat(filepath.Join(root, ownerType)); err != nil {
		t.Fatalf("refused delete removed the owner directory: %v", err)
	}
	if _, err := deployers.Registries.Get(domain.DeploymentProviderType(ownerType)); err != nil {
		t.Fatalf("refused delete unregistered the owner: %v", err)
	}

	if _, err := market.Delete(context.Background(), reuserType); err != nil {
		t.Fatalf("reuser delete failed: %v", err)
	}
	if _, err := market.Delete(context.Background(), ownerType); err != nil {
		t.Fatalf("owner delete after reuser removal failed: %v", err)
	}
	if _, ok := providerschema.Envelopes.GetEnvelope(sharedAccess, providerschema.CategoryAccess); ok {
		t.Fatal("owner access schema survived final delete")
	}
	if len(catalog.Entries()) != 0 {
		t.Fatalf("catalog not empty after deletes: %+v", catalog.Entries())
	}
}

func TestE2E_MarketMissingReleaseFailsWithoutStoppingService(t *testing.T) {
	const providerType = "e2e-market-no-release"
	var indexMu sync.RWMutex
	index := `{"plugins":[{"provider_type":"e2e-market-no-release","version":"1.0.0","binary":"webhook-deployer","access_provider_type":"e2e-market-no-release-access","protocol_version":1}]}`
	release := buildMarketRelease(t, providerType, "1.0.0", "")
	server := httptest.NewServer(markettest.WithReleaseDetails(http.HandlerFunc(func(w http.ResponseWriter, req *http.Request) {
		if req.URL.Path == "/index.json" {
			indexMu.RLock()
			defer indexMu.RUnlock()
			_, _ = io.WriteString(w, index)
			return
		}
		if strings.Contains(req.URL.Path, "/releases/download/") {
			_, _ = w.Write(release.archive)
			return
		}
		w.WriteHeader(http.StatusNotFound)
	})))
	defer server.Close()
	root := t.TempDir()
	catalog := pluginhost.NewCatalog()
	t.Cleanup(catalog.Close)
	previous := pluginhost.GlobalReloader()
	pluginhost.SetGlobalReloader(pluginhost.NewReloader(plugin.PluginConfig{PluginDir: root}, catalog, slog.Default()))
	t.Cleanup(func() { pluginhost.SetGlobalReloader(previous) })
	market, source := newLifecycleMarket(t, root, server)
	job, err := market.Install(context.Background(), providerType, source.ID)
	if err != nil {
		t.Fatal(err)
	}
	if status := marketJobResult(t, job); status.State != pluginhost.JobFailed || !strings.Contains(status.Error, "release") {
		t.Fatalf("missing release not reported as a failed job: %+v", status)
	}
	if len(catalog.Entries()) != 0 {
		t.Fatal("invalid release appeared in catalog")
	}
	valid, err := json.Marshal(map[string]any{"plugins": []plugin.MarketManifest{release.manifest}})
	if err != nil {
		t.Fatal(err)
	}
	indexMu.Lock()
	index = string(valid)
	indexMu.Unlock()
	retry, err := market.Install(context.Background(), providerType, source.ID)
	if err != nil {
		t.Fatal(err)
	}
	if status := marketJobResult(t, retry); status.State != pluginhost.JobInstalled {
		t.Fatalf("service did not recover for valid install: %+v", status)
	}
}

func TestE2E_MarketCannotReplaceManualPluginInAnotherDirectory(t *testing.T) {
	const providerType = "e2e-manual-conflict"
	root := t.TempDir()
	dir := setupE2EPlugin(t, root, providerType, providerType+"-access", map[string]any{"schemaRevision": "manual"})
	manualDir := filepath.Join(root, "custom-folder")
	if err := os.Rename(dir, manualDir); err != nil {
		t.Fatal(err)
	}
	cfg := plugin.PluginConfig{PluginDir: root}
	catalog, errs := pluginhost.ScanAndRegister(context.Background(), cfg, slog.Default())
	t.Cleanup(catalog.Close)
	if len(errs) != 0 {
		t.Fatal(errs)
	}
	previous := pluginhost.GlobalReloader()
	pluginhost.SetGlobalReloader(pluginhost.NewReloader(cfg, catalog, slog.Default()))
	t.Cleanup(func() { pluginhost.SetGlobalReloader(previous) })
	release := buildMarketRelease(t, providerType, "2.0.0", "")
	results := make(chan webhookResult, 1)
	server := httptest.NewServer(markettest.WithReleaseDetails(http.HandlerFunc(func(w http.ResponseWriter, req *http.Request) {
		switch req.URL.Path {
		case "/index.json":
			_ = json.NewEncoder(w).Encode(map[string]any{"plugins": []plugin.MarketManifest{release.manifest}})
		case "/deploy":
			var result webhookResult
			if err := json.NewDecoder(req.Body).Decode(&result); err != nil {
				t.Error(err)
			}
			results <- result
		default:
			_, _ = w.Write(release.archive)
		}
	})))
	defer server.Close()
	market, source := newLifecycleMarket(t, root, server)
	job, err := market.Install(context.Background(), providerType, source.ID)
	if err != nil {
		t.Fatal(err)
	}
	if status := marketJobResult(t, job); status.State != pluginhost.JobFailed {
		t.Fatalf("market replaced manual plugin: %+v", status)
	}
	if _, err := os.Stat(filepath.Join(root, providerType)); !os.IsNotExist(err) {
		t.Fatalf("market installed a duplicate provider directory: %v", err)
	}
	factory, err := deployers.Registries.Get(domain.DeploymentProviderType(providerType))
	if err != nil {
		t.Fatal(err)
	}
	if result := deployFixture(t, factory, server.URL+"/deploy", results); result.Version != "manual" {
		t.Fatalf("manual plugin replaced: %+v", result)
	}
}
