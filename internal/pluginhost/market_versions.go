package pluginhost

import (
	"errors"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"strings"

	"github.com/certimate-go/certimate/pkg/plugin"
)

const (
	marketTempPrefix         = ".tmp-"
	marketCurrentPrefix      = marketTempPrefix + "current-"
	marketMigrationPrefix    = marketTempPrefix + "migrate-"
	legacyMarketBackupPrefix = ".bak-"
	legacyVersionPrefix      = plugin.MarketVersionPrefix + "legacy-"
)

func switchMarketVersion(installDir, versionDir string) error {
	marker, err := os.CreateTemp(filepath.Dir(installDir), marketCurrentPrefix)
	if err != nil {
		return err
	}
	defer os.Remove(marker.Name())
	_, writeErr := marker.WriteString(filepath.Base(versionDir) + "\n")
	if err := errors.Join(writeErr, marker.Close()); err != nil {
		return err
	}
	return os.Rename(marker.Name(), filepath.Join(installDir, plugin.MarketVersionFile))
}

func stageMarketInstallDir(installDir, versionDir string) (string, error) {
	staged, err := os.MkdirTemp(filepath.Dir(installDir), marketCurrentPrefix)
	if err != nil {
		return "", err
	}
	if err := switchMarketVersion(staged, versionDir); err != nil {
		os.RemoveAll(staged)
		return "", err
	}
	return staged, nil
}

func migrateMarketInstall(installDir string) (string, error) {
	parent, provider := filepath.Dir(installDir), filepath.Base(installDir)
	backup := filepath.Join(parent, legacyVersionPrefix+provider)
	if _, err := os.Lstat(backup); !os.IsNotExist(err) {
		if err == nil {
			err = fmt.Errorf("plugin backup already exists: %s", backup)
		}
		return "", err
	}
	staged := filepath.Join(parent, marketMigrationPrefix+provider)
	if err := os.Mkdir(staged, 0o700); err != nil {
		return "", err
	}
	if err := switchMarketVersion(staged, backup); err != nil {
		os.RemoveAll(staged)
		return "", err
	}
	if err := os.Rename(installDir, backup); err != nil {
		os.RemoveAll(staged)
		return "", err
	}
	if err := os.Rename(staged, installDir); err != nil {
		if restoreErr := os.Rename(backup, installDir); restoreErr != nil {
			return "", fmt.Errorf("%w: %w", ErrUpdateCorrupted, errors.Join(err, restoreErr))
		}
		os.RemoveAll(staged)
		return "", err
	}
	return backup, nil
}

func discardMarketVersion(root, provider, versionDir string) {
	active, err := plugin.ResolvePluginDir(filepath.Join(root, provider))
	if err == nil && active != versionDir {
		os.RemoveAll(versionDir)
	}
}

func finishMarketMigrations(pluginDir string, entries []fs.DirEntry) error {
	for _, entry := range entries {
		provider, found := strings.CutPrefix(entry.Name(), marketMigrationPrefix)
		if !found || !entry.IsDir() || plugin.ValidateProviderType(provider) != nil {
			continue
		}
		target := filepath.Join(pluginDir, provider)
		if _, err := os.Lstat(target); !os.IsNotExist(err) {
			if err != nil {
				return err
			}
			continue
		}
		staged := filepath.Join(pluginDir, entry.Name())
		version, err := plugin.ResolvePluginDir(staged)
		if err != nil {
			return err
		}
		if version != filepath.Join(pluginDir, legacyVersionPrefix+provider) {
			return fmt.Errorf("unexpected version directory for plugin migration %q", provider)
		}
		if err := os.Rename(staged, target); err != nil {
			return err
		}
	}
	return nil
}
