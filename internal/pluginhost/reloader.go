package pluginhost

import (
	"context"
	"fmt"
	"log/slog"
	"os"
	"path/filepath"
	"sort"
	"sync"
	"time"

	"github.com/certimate-go/certimate/pkg/plugin"
)

type Reloader struct {
	cfg     plugin.PluginConfig
	catalog *Catalog
	manager *plugin.Manager
	mu      sync.Mutex
	logger  *slog.Logger
}

func NewReloader(cfg plugin.PluginConfig, catalog *Catalog, logger *slog.Logger) *Reloader {
	if logger == nil {
		logger = slog.Default()
	}
	return &Reloader{cfg: cfg, catalog: catalog, manager: plugin.NewManager(cfg, logger), logger: logger.With(slog.String("component", "pluginreloader"))}
}

func (r *Reloader) Start(ctx context.Context, watcher *Watcher) {
	go func() {
		for {
			select {
			case <-ctx.Done():
				return
			case <-watcher.ReloadTrigger():
				r.reload(ctx, true)
			}
		}
	}()
}

type ReloadResult struct {
	Added   []string `json:"added"`
	Changed []string `json:"changed"`
	Removed []string `json:"removed"`
	Errors  []string `json:"errors"`
}

func (r *Reloader) ReloadNow(ctx context.Context) *ReloadResult {
	return r.reload(ctx, false)
}

func (r *Reloader) reload(ctx context.Context, checkStamps bool) *ReloadResult {
	if !r.mu.TryLock() {
		return &ReloadResult{Errors: []string{"reload already in progress"}}
	}
	defer r.mu.Unlock()
	return r.reloadLocked(ctx, checkStamps)
}

func (r *Reloader) lock(ctx context.Context) error {
	ticker := time.NewTicker(25 * time.Millisecond)
	defer ticker.Stop()
	for {
		if err := ctx.Err(); err != nil {
			return err
		}
		if r.mu.TryLock() {
			return nil
		}
		select {
		case <-ctx.Done():
			return ctx.Err()
		case <-ticker.C:
		}
	}
}

func (r *Reloader) reloadLocked(ctx context.Context, checkStamps bool) *ReloadResult {
	result := &ReloadResult{}
	discovered, failures := plugin.Discover(ctx, r.cfg)
	for _, failure := range failures {
		registerStaleDiscoveryFailure(r.catalog, failure, r.logger)
		result.Errors = append(result.Errors, fmt.Sprintf("discovery: %s: %v", failure.Dir, failure.Err))
	}
	if ctx.Err() != nil {
		result.Errors = append(result.Errors, ctx.Err().Error())
		return result
	}
	current := r.catalog.registered()
	var prepared []*registeredPlugin
	loaded := make(map[string]bool)
	for _, dp := range discovered {
		name := dp.Manifest.ProviderType
		old := current[name]
		var stamps []pluginFileStamp
		if old != nil && checkStamps {
			var err error
			stamps, err = pluginFileStamps(dp)
			if err != nil {
				result.Errors = append(result.Errors, fmt.Sprintf("inspect %q: %v", name, err))
				continue
			}
			if samePluginStamps(old.stamps, stamps) {
				continue
			}
		}
		fingerprint, err := pluginFingerprint(dp)
		if err != nil {
			releasePluginPages(dp.BinaryPath)
			result.Errors = append(result.Errors, fmt.Sprintf("inspect %q: %v", name, err))
			continue
		}
		if old != nil && old.fingerprint == fingerprint {
			releasePluginPages(dp.BinaryPath)
			if stamps != nil {
				old.stamps = stamps
			}
			continue
		}
		candidate, err := r.catalog.preparePlugin(ctx, r.manager, dp, r.logger, fingerprint)
		if err != nil {
			registerIncompatibleAccessOwner(r.catalog, dp, err, r.logger)
			result.Errors = append(result.Errors, fmt.Sprintf("load %q: %v", name, err))
			continue
		}
		prepared = append(prepared, candidate)
	}
	ordered, ownershipErrors := r.catalog.resolveAccessOwnership(prepared)
	for _, err := range ownershipErrors {
		result.Errors = append(result.Errors, err.Error())
	}
	for _, candidate := range ordered {
		name := candidate.source.Manifest.ProviderType
		if err := r.catalog.publishAndCache(ctx, candidate, r.logger); err != nil {
			result.Errors = append(result.Errors, fmt.Sprintf("load %q: %v", name, err))
			continue
		}
		loaded[name] = true
		if current[name] == nil {
			result.Added = append(result.Added, name)
		} else {
			result.Changed = append(result.Changed, name)
		}
	}
	for _, candidate := range prepared {
		if !loaded[candidate.source.Manifest.ProviderType] {
			os.RemoveAll(candidate.runtimeDir)
		}
	}
	for name, old := range current {
		if loaded[name] {
			continue
		}
		if _, err := os.Stat(old.installDir()); os.IsNotExist(err) {
			if old.ownsAccess {
				if reusers := r.catalog.accessReusers(old.accessType); len(reusers) > 0 {
					result.Errors = append(result.Errors, fmt.Sprintf("access owner %q is missing; access type %q still used by %v", name, old.accessType, reusers))
				}
			}
			r.catalog.unregister(name)
			r.catalog.deleteRegistration(ctx, name, r.logger)
			if old.source.InstallDir != "" {
				r.catalog.runtimeDirs.retire(old.source.Dir)
			}
			result.Removed = append(result.Removed, name)
		}
	}
	sort.Strings(result.Added)
	sort.Strings(result.Changed)
	sort.Strings(result.Removed)
	return result
}

func (r *Reloader) activate(ctx context.Context, providerType, versionDir string, update bool) (*ReloadResult, error) {
	if err := r.lock(ctx); err != nil {
		return nil, err
	}
	defer r.mu.Unlock()

	installDir := filepath.Join(r.cfg.PluginDir, providerType)
	existing := r.catalog.registered()[providerType]
	if existing != nil {
		if !update || existing.installDir() != installDir {
			return nil, ErrAlreadyInstalled
		}
	}
	dp, err := plugin.DiscoverPlugin(versionDir, r.cfg)
	if err != nil {
		return nil, err
	}
	if dp.Manifest.ProviderType != providerType {
		return nil, fmt.Errorf("plugin identity does not match %q", providerType)
	}
	dp.InstallDir = installDir
	prepared, err := r.catalog.preparePlugin(ctx, r.manager, dp, r.logger, "")
	if err != nil {
		return nil, err
	}
	published := false
	defer func() {
		if !published && prepared.runtimeDir != "" {
			os.RemoveAll(prepared.runtimeDir)
		}
	}()

	ordered, resolveErrs := r.catalog.resolveAccessOwnership([]*registeredPlugin{prepared})
	if len(resolveErrs) > 0 {
		return nil, resolveErrs[0]
	}

	var previous string
	if update {
		previous, err = plugin.ResolvePluginDir(installDir)
		if err != nil {
			return nil, err
		}
		if previous == installDir {
			previous, err = migrateMarketInstall(installDir)
			if err != nil {
				return nil, err
			}
		}
		if err := switchMarketVersion(installDir, versionDir); err != nil {
			return nil, err
		}
	} else {
		if _, err := os.Lstat(installDir); err == nil {
			return nil, ErrAlreadyInstalled
		} else if !os.IsNotExist(err) {
			return nil, err
		}
		staged, err := stageMarketInstallDir(installDir, versionDir)
		if err != nil {
			return nil, err
		}
		defer os.RemoveAll(staged)
		if err := os.Rename(staged, installDir); err != nil {
			return nil, err
		}
	}

	if err := r.catalog.publishAndCache(ctx, ordered[0], r.logger); err != nil {
		if update {
			if rollbackErr := switchMarketVersion(installDir, previous); rollbackErr != nil {
				return nil, fmt.Errorf("%w: %v (cause: %v)", ErrUpdateCorrupted, rollbackErr, err)
			}
			return nil, fmt.Errorf("%w: %v", ErrUpdateRolledBack, err)
		}
		if rollbackErr := os.RemoveAll(installDir); rollbackErr != nil {
			return nil, fmt.Errorf("%w: %v (cause: %v)", ErrUpdateCorrupted, rollbackErr, err)
		}
		return nil, err
	}
	published = true
	if update {
		if existing == nil || existing.source.Dir != previous {
			r.catalog.runtimeDirs.retire(previous)
		}
		return &ReloadResult{Changed: []string{providerType}}, nil
	}
	return &ReloadResult{Added: []string{providerType}}, nil
}

func (r *Reloader) remove(ctx context.Context, providerType string) (*ReloadResult, error) {
	if err := r.lock(ctx); err != nil {
		return nil, err
	}
	defer r.mu.Unlock()
	if err := r.catalog.refuseRemoval(providerType); err != nil {
		return nil, err
	}
	installDir := filepath.Join(r.cfg.PluginDir, providerType)
	versionDir, err := plugin.ResolvePluginDir(installDir)
	if err != nil {
		return nil, err
	}
	if err := os.RemoveAll(installDir); err != nil {
		return nil, err
	}
	r.catalog.unregister(providerType)
	r.catalog.deleteRegistration(ctx, providerType, r.logger)
	if versionDir != installDir {
		r.catalog.runtimeDirs.retire(versionDir)
	}
	return &ReloadResult{Removed: []string{providerType}}, nil
}

func (r *Reloader) Close() {
	r.mu.Lock()
	defer r.mu.Unlock()
	r.catalog.Close()
}
