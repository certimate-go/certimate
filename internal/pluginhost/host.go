package pluginhost

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"os"
	"path/filepath"
	"strings"

	"github.com/certimate-go/certimate/internal/domain"
	"github.com/certimate-go/certimate/internal/providerschema"
	"github.com/certimate-go/certimate/pkg/plugin"
)

func ScanAndRegister(ctx context.Context, cfg plugin.PluginConfig, logger *slog.Logger) (*Catalog, []error) {
	return ScanAndRegisterWithCache(ctx, cfg, logger, nil)
}

func ScanAndRegisterWithCache(ctx context.Context, cfg plugin.PluginConfig, logger *slog.Logger, cache RegistrationCacheRepository) (*Catalog, []error) {
	if logger == nil {
		logger = slog.Default()
	}
	catalog := NewCatalog()
	catalog.cache = cache
	wireAccessCheckKnownProviders(catalog)

	if cfg.PluginDir == "" {
		return catalog, nil
	}
	if info, err := os.Stat(cfg.PluginDir); err != nil || !info.IsDir() {
		logger.Debug("plugin dir not present, skipping plugin scan", slog.String("dir", cfg.PluginDir))
		return catalog, nil
	}

	manager := plugin.NewManager(cfg, logger)

	discovered, failures := plugin.Discover(ctx, cfg)

	var errs []error
	for _, f := range failures {
		logger.Warn("plugin discovery skipped entry",
			slog.String("dir", f.Dir),
			slog.Any("error", f.Err))
		registerStaleDiscoveryFailure(catalog, f, logger)
		errs = append(errs, f)
	}

	var prepared []*registeredPlugin
	for _, dp := range discovered {
		if dp.InstallDir == "" && filepath.Base(dp.Dir) == dp.Manifest.ProviderType {
			meta, _ := plugin.ReadMarketMeta(cfg.PluginDir, dp.Manifest.ProviderType)
			if meta.Origin().ID != "" {
				installDir := dp.Dir
				versionDir, err := migrateMarketInstall(installDir)
				if err == nil {
					dp, err = plugin.DiscoverPlugin(versionDir, cfg)
					if err != nil {
						errs = append(errs, err)
						continue
					}
					dp.InstallDir = installDir
				} else {
					logger.Warn("market: could not migrate installed plugin", slog.String("dir", installDir), slog.Any("error", err))
				}
			}
		}
		if p := catalog.restorePlugin(ctx, manager, dp, logger); p != nil {
			prepared = append(prepared, p)
			continue
		}
		p, err := catalog.preparePlugin(ctx, manager, dp, logger, "")
		if err != nil {
			logger.Error("plugin registration failed",
				slog.String("provider", dp.Manifest.ProviderType),
				slog.Any("error", err))
			registerIncompatibleAccessOwner(catalog, dp, err, logger)
			errs = append(errs, fmt.Errorf("plugin %q: %w", dp.Manifest.ProviderType, err))
			continue
		}
		prepared = append(prepared, p)
	}
	ordered, resolveErrs := catalog.resolveAccessOwnership(prepared)
	for _, err := range resolveErrs {
		logger.Error("plugin access ownership conflict", slog.Any("error", err))
		errs = append(errs, err)
	}
	for _, p := range ordered {
		if err := catalog.publishAndCache(ctx, p, logger); err != nil {
			logger.Error("plugin registration failed",
				slog.String("provider", p.source.Manifest.ProviderType),
				slog.Any("error", err))
			errs = append(errs, fmt.Errorf("plugin %q: %w", p.source.Manifest.ProviderType, err))
		}
	}
	return catalog, errs
}

func configSchemaCategory(capability string) providerschema.Category {
	switch capability {
	case plugin.CapabilityDns:
		return providerschema.CategoryApply
	case plugin.CapabilityNotify:
		return providerschema.CategoryNotify
	case plugin.CapabilityPurge:
		return providerschema.CategoryPurge
	default:
		return providerschema.CategoryDeploy
	}
}

func defaultAccessUsages(capability string) []string {
	switch capability {
	case plugin.CapabilityDns:
		return []string{"dns"}
	case plugin.CapabilityNotify:
		return []string{"notification"}
	default:
		return []string{"hosting"}
	}
}

func isCoreOwnedAccessType(accessType string) bool {
	if domain.IsBuiltInAccessProviderType(domain.AccessProviderType(accessType)) {
		return true
	}
	if providerschema.Registries.Has(accessType, providerschema.CategoryAccess) {
		return true
	}
	return false
}

func (c *Catalog) preparePlugin(ctx context.Context, manager *plugin.Manager, dp *plugin.DiscoveredPlugin, logger *slog.Logger, fingerprint string) (*registeredPlugin, error) {
	defer releasePluginPages(dp.BinaryPath)
	if fingerprint == "" {
		var err error
		fingerprint, err = pluginFingerprint(dp)
		if err != nil {
			return nil, err
		}
	}
	runtimeDP := dp
	var runtimeDir string
	var meta *plugin.Metadata
	var schema *plugin.ConfigSchema
	var err error
	accepted := false
	defer func() {
		if runtimeDir != "" && runtimeDP != nil {
			releasePluginPages(runtimeDP.BinaryPath)
		}
		if !accepted && runtimeDir != "" {
			os.RemoveAll(runtimeDir)
		}
	}()
	if dp.InstallDir != "" {
		meta, schema, err = manager.Bootstrap(ctx, runtimeDP)
	}
	if dp.InstallDir == "" || errors.Is(err, os.ErrPermission) {
		runtimeDP, runtimeDir, err = snapshotPlugin(dp, "")
		if err != nil {
			return nil, err
		}
		meta, schema, err = manager.Bootstrap(ctx, runtimeDP)
		if errors.Is(err, os.ErrPermission) {
			os.RemoveAll(runtimeDir)
			runtimeDP, runtimeDir, err = snapshotPlugin(dp, filepath.Dir(dp.Dir))
			if err == nil {
				meta, schema, err = manager.Bootstrap(ctx, runtimeDP)
			}
			if err != nil {
				return nil, fmt.Errorf("plugin runtime needs a writable executable directory; configure TMPDIR accordingly: %w", err)
			}
		}
	}
	if err != nil {
		return nil, fmt.Errorf("bootstrap: %w", err)
	}
	registered, err := buildRegistration(manager, dp, runtimeDP, logger, meta, schema)
	if err != nil {
		return nil, err
	}
	stamps, err := pluginFileStamps(dp)
	if err != nil {
		return nil, err
	}
	after, err := pluginFingerprint(dp)
	if err != nil {
		return nil, err
	}
	if fingerprint != after {
		return nil, fmt.Errorf("plugin changed while loading")
	}
	registered.fingerprint = fingerprint
	registered.stamps = stamps
	registered.runtimeDir = runtimeDir
	if c.cache != nil {
		registered.pendingCache = encodeRegistration(manager.Config(), registered, meta, schema)
	}
	accepted = true
	return registered, nil
}

func buildRegistration(manager *plugin.Manager, dp, runtimeDP *plugin.DiscoveredPlugin, logger *slog.Logger, meta *plugin.Metadata, schema *plugin.ConfigSchema) (*registeredPlugin, error) {
	if meta == nil || schema == nil {
		return nil, fmt.Errorf("plugin returned empty metadata or schema")
	}
	if meta.ProtocolVersion != plugin.ProtocolVersion {
		return nil, &plugin.ErrPluginIncompatible{ProviderType: meta.ProviderType, Have: meta.ProtocolVersion, Want: plugin.ProtocolVersion}
	}
	if meta.AccessProviderType == "" {
		meta.AccessProviderType = meta.ProviderType
	}
	if meta.ProviderType != dp.Manifest.ProviderType || meta.AccessProviderType != dp.Manifest.AccessProviderType {
		return nil, fmt.Errorf("plugin metadata identity does not match manifest: provider %q/%q, access %q/%q", meta.ProviderType, dp.Manifest.ProviderType, meta.AccessProviderType, dp.Manifest.AccessProviderType)
	}
	capability := dp.Manifest.Capability
	if meta.Capability != "" && meta.Capability != capability {
		return nil, fmt.Errorf("plugin metadata capability %q does not match manifest capability %q", meta.Capability, capability)
	}
	providerType, accessType := meta.ProviderType, meta.AccessProviderType
	var envelopes []*providerschema.Envelope
	addEnvelope := func(name string, raw []byte, category providerschema.Category) error {
		env, err := parseEnvelope(raw)
		if err != nil {
			return err
		}
		if env.SchemaVersion != "" && env.SchemaVersion != providerschema.SchemaVersion {
			return fmt.Errorf("unsupported schema version %q", env.SchemaVersion)
		}
		env.SchemaVersion = providerschema.SchemaVersion
		env.Provider = name
		env.Category = category
		if env.Schema.Columns == nil {
			env.Schema.Columns = []providerschema.Column{}
		}
		envelopes = append(envelopes, env)
		return nil
	}
	if err := addEnvelope(providerType, schema.ProviderSchemaJSON, configSchemaCategory(capability)); err != nil {
		return nil, fmt.Errorf("provider schema: %w", err)
	}
	ownsAccess := false
	if len(schema.AccessSchemaJSON) > 0 {
		if isCoreOwnedAccessType(accessType) {
			return nil, fmt.Errorf("access type %q is owned by core built-ins; plugin %q must reuse it without shipping an access schema", accessType, providerType)
		}
		if err := addEnvelope(accessType, schema.AccessSchemaJSON, providerschema.CategoryAccess); err != nil {
			return nil, fmt.Errorf("access schema: %w", err)
		}
		ownsAccess = true
	}
	usages := dp.Manifest.Usages
	if len(usages) == 0 {
		usages = defaultAccessUsages(capability)
	}
	registered := &registeredPlugin{
		source: dp, runtimePlugin: runtimeDP,
		capability: capability, accessType: accessType, ownsAccess: ownsAccess,
		envelopes: envelopes,
		entry: &CatalogEntry{
			Capability: capability, ProviderType: providerType, AccessProviderType: accessType,
			ProviderAliases: dp.Manifest.ProviderAliases,
			OwnsAccess:      ownsAccess, Category: meta.Category, DisplayNameKey: meta.DisplayNameKey,
			AccessDisplayNameKey: meta.AccessDisplayNameKey, Icon: readIcon(dp, logger), I18n: schema.I18n,
			AccessUsages: usages, priority: dp.Manifest.Priority,
		},
	}
	switch capability {
	case plugin.CapabilityDns:
		factory := newPluginDnsChallengerFactory(manager, runtimeDP, logger)
		registered.factory = factory
		registered.newChallenger = factory.new
	case plugin.CapabilityNotify:
		factory := &pluginNotifierFactory{
			manager: manager, dp: runtimeDP, providerType: providerType,
			logLevel: manager.Config().LogLevel, logger: logger.With(slog.String("plugin", providerType)),
		}
		registered.factory = factory
		registered.newNotifier = factory.new
	case plugin.CapabilityPurge:
		factory := &pluginPurgerFactory{
			manager: manager, dp: runtimeDP, providerType: providerType,
			logLevel: manager.Config().LogLevel, logger: logger.With(slog.String("plugin", providerType)),
		}
		registered.factory = factory
		registered.newPurger = factory.new
	default:
		factory := &pluginDeployerFactory{
			manager: manager, dp: runtimeDP, providerType: providerType,
			logLevel: manager.Config().LogLevel, logger: logger.With(slog.String("plugin", providerType)),
		}
		registered.factory = factory
		registered.newDeployer = factory.new
	}
	if ownsAccess || meta.SupportsAccessCheck {
		registered.accessCheck = &accessCheckState{
			supportsCheck:     meta.SupportsAccessCheck,
			manager:           manager,
			dp:                runtimeDP,
			accessType:        accessType,
			ownerProviderType: providerType,
			logger:            logger.With(slog.String("plugin", providerType)),
		}
	}
	return registered, nil
}

func parseEnvelope(raw []byte) (*providerschema.Envelope, error) {
	if len(raw) == 0 {
		return &providerschema.Envelope{SchemaVersion: providerschema.SchemaVersion}, nil
	}
	var env providerschema.Envelope
	if err := json.Unmarshal(raw, &env); err != nil {
		return nil, err
	}
	return &env, nil
}

func readIcon(dp *plugin.DiscoveredPlugin, logger *slog.Logger) string {
	iconName := strings.TrimSpace(dp.Manifest.Icon)
	if iconName == "" {
		return ""
	}
	iconPath := iconName
	if !filepath.IsAbs(iconPath) {
		iconPath = filepath.Join(dp.Dir, iconName)
	}
	data, err := os.ReadFile(iconPath)
	if err != nil {
		logger.Debug("plugin icon unreadable, using placeholder",
			slog.String("provider", dp.Manifest.ProviderType),
			slog.String("icon", iconPath))
		return ""
	}
	mime, ok := mimeForExt(filepath.Ext(iconName))
	if !ok {
		logger.Debug("plugin icon format unsupported, using placeholder",
			slog.String("provider", dp.Manifest.ProviderType),
			slog.String("icon", iconPath))
		return ""
	}
	return "data:" + mime + ";base64," + base64.StdEncoding.EncodeToString(data)
}

func mimeForExt(ext string) (string, bool) {
	switch strings.ToLower(ext) {
	case ".png":
		return "image/png", true
	case ".jpg", ".jpeg":
		return "image/jpeg", true
	case ".gif":
		return "image/gif", true
	case ".webp":
		return "image/webp", true
	case ".svg":
		return "image/svg+xml", true
	default:
		return "", false
	}
}
