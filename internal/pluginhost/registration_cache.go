package pluginhost

import (
	"context"
	"crypto/sha256"
	"encoding/json"
	"fmt"
	"log/slog"
	"os"
	"os/exec"
	"runtime"

	"github.com/certimate-go/certimate/internal/providerschema"
	"github.com/certimate-go/certimate/pkg/plugin"
)

// RegistrationCacheRepository stores one bootstrap result per provider. Discovery and
// registration still validate the installed plugin on every host startup.
type RegistrationCacheRepository interface {
	Load(context.Context, string) ([]byte, error)
	Save(context.Context, string, []byte) error
	Delete(context.Context, string) error
}

type cachedRegistration struct {
	Checksum    string
	Fingerprint string
	Metadata    plugin.Metadata
	Schema      plugin.ConfigSchema
	Snapshot    bool
}

// Bind the payload to the discovered version and every file bootstrap could
// have read. A preserved mtime alone must never turn a changed file into a hit.
func (r cachedRegistration) checksum(cfg plugin.PluginConfig, dp *plugin.DiscoveredPlugin, stamps []pluginFileStamp) string {
	h := sha256.New()
	fmt.Fprintf(h, "registration-v1:%s:%s:%q:%d:%s\n", runtime.GOOS, runtime.GOARCH, cfg.CoreVersion, plugin.ProtocolVersion, providerschema.SchemaVersion)
	r.Checksum = ""
	enc := json.NewEncoder(h)
	if enc.Encode(r) != nil || enc.Encode(dp.Manifest) != nil {
		return ""
	}
	fmt.Fprintf(h, "%q:%q:%q\n", dp.InstallDir, dp.Dir, dp.BinaryPath)
	for _, stamp := range stamps {
		info := stamp.info
		id := pluginFileIdentity(info)
		fmt.Fprintf(h, "%q:%d:%d:%d:%d:%d:%d\n", stamp.path, info.Size(), info.Mode(), info.ModTime().UnixNano(), id.device, id.inode, id.changed)
	}
	return fmt.Sprintf("%x", h.Sum(nil))
}

func encodeRegistration(cfg plugin.PluginConfig, p *registeredPlugin, meta *plugin.Metadata, schema *plugin.ConfigSchema) []byte {
	record := cachedRegistration{Fingerprint: p.fingerprint, Metadata: *meta, Schema: *schema, Snapshot: p.runtimeDir != ""}
	record.Metadata.RuntimeConfigJSON = nil
	record.Checksum = record.checksum(cfg, p.source, p.stamps)
	if record.Checksum == "" {
		return nil
	}
	data, _ := json.Marshal(record)
	return data
}

func (c *Catalog) restorePlugin(ctx context.Context, manager *plugin.Manager, dp *plugin.DiscoveredPlugin, logger *slog.Logger) (restored *registeredPlugin) {
	if c.cache == nil {
		return nil
	}
	name := dp.Manifest.ProviderType
	data, err := c.cache.Load(ctx, name)
	if err != nil {
		logger.Warn("plugin registration cache read failed", "provider", name, "error", err)
		return nil
	}
	var record cachedRegistration
	if len(data) == 0 || json.Unmarshal(data, &record) != nil || record.Checksum == "" {
		return nil
	}
	stamps, err := pluginFileStamps(dp)
	if err != nil || record.Checksum != record.checksum(manager.Config(), dp, stamps) {
		return nil
	}

	// Where stable file IDs or change times are unavailable, verify the
	// contents instead. Only the plugin subprocess can be skipped there.
	for _, stamp := range stamps {
		id := pluginFileIdentity(stamp.info)
		if id.inode == 0 || id.changed == 0 {
			defer releasePluginPages(dp.BinaryPath)
			if digest, err := pluginFingerprint(dp); err != nil || digest != record.Fingerprint {
				return nil
			}
			break
		}
	}

	runtimeDP := dp
	var runtimeDir string
	if dp.InstallDir == "" || record.Snapshot {
		defer releasePluginPages(dp.BinaryPath)
		runtimeDP, runtimeDir, err = snapshotPlugin(dp, "")
		if err != nil {
			return nil
		}
		defer func() {
			releasePluginPages(runtimeDP.BinaryPath)
			if restored == nil {
				os.RemoveAll(runtimeDir)
			}
		}()
	}
	// A mount may have become noexec since the last bootstrap. Let the
	// normal loader choose a working runtime directory in that case.
	if _, err := exec.LookPath(runtimeDP.BinaryPath); err != nil {
		return nil
	}
	p, err := buildRegistration(manager, dp, runtimeDP, logger, &record.Metadata, &record.Schema)
	if err != nil {
		return nil
	}
	after, err := pluginFileStamps(dp)
	if err != nil || !samePluginStamps(stamps, after) {
		return nil
	}
	p.fingerprint = record.Fingerprint
	p.stamps = stamps
	p.runtimeDir = runtimeDir
	return p
}

func (c *Catalog) publishAndCache(ctx context.Context, p *registeredPlugin, logger *slog.Logger) error {
	data := p.pendingCache
	p.pendingCache = nil
	if err := c.publish(p); err != nil {
		return err
	}
	if len(data) != 0 {
		name := p.source.Manifest.ProviderType
		if err := c.cache.Save(ctx, name, data); err != nil {
			logger.Warn("plugin registration cache write failed", "provider", name, "error", err)
		}
	}
	return nil
}

func (c *Catalog) deleteRegistration(ctx context.Context, name string, logger *slog.Logger) {
	if c.cache != nil {
		if err := c.cache.Delete(ctx, name); err != nil {
			logger.Warn("plugin registration cache delete failed", "provider", name, "error", err)
		}
	}
}
