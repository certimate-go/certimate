package repository

import (
	"errors"
	"testing"

	"github.com/pocketbase/pocketbase/core"
	"github.com/stretchr/testify/require"

	"github.com/certimate-go/certimate/internal/domain"
	_ "github.com/certimate-go/certimate/migrations"
)

func TestSSHHostKeyStore(t *testing.T) {
	pb := core.NewBaseApp(core.BaseAppConfig{DataDir: t.TempDir()})
	require.NoError(t, pb.Bootstrap())
	t.Cleanup(func() { pb.ResetBootstrapState() })

	var legacy core.MigrationsList
	for _, m := range core.AppMigrations.Items() {
		if m.File < "1797292800_ssh_host_keys.go" {
			legacy.Add(m)
		}
	}
	_, err := core.NewMigrationsRunner(pb, legacy).Up()
	require.NoError(t, err)
	collection, err := pb.FindCollectionByNameOrId("access")
	require.NoError(t, err)
	record := core.NewRecord(collection)
	record.Set("provider", "ssh")
	record.Set("name", "first-use")
	record.Set("config", map[string]any{
		"host": "server", "port": 2222, "extra": "preserve",
		"jumpServers": []any{map[string]any{"host": "jump"}},
	})
	require.NoError(t, pb.Save(record))
	require.NoError(t, pb.RunAllMigrations())

	target := &SSHHostKeyStore{pb: pb, accessId: record.Id}
	jump := &SSHHostKeyStore{pb: pb, accessId: record.Id, jump: 1}
	writeErr := errors.New("cannot persist host key")
	hook := pb.OnRecordUpdate("access").BindFunc(func(*core.RecordEvent) error { return writeErr })
	_, err = jump.LoadOrStoreHostKey("jump:22", "rejected")
	require.ErrorIs(t, err, writeErr)
	pb.OnRecordUpdate("access").Unbind(hook)
	pin, err := jump.LoadOrStoreHostKey("jump:22", "jump-key")
	require.NoError(t, err)
	require.Equal(t, "jump-key", pin)
	_, err = target.LoadOrStoreHostKey("server:22", "wrong-port")
	require.Error(t, err)
	missing := &SSHHostKeyStore{pb: pb, accessId: record.Id, jump: 2}
	_, err = missing.LoadOrStoreHostKey("jump:22", "unknown-jump")
	require.Error(t, err)

	type result struct {
		pin string
		err error
	}
	results := make(chan result, 2)
	for _, fingerprint := range []string{"first", "second"} {
		go func() {
			pin, err := target.LoadOrStoreHostKey("server:2222", fingerprint)
			results <- result{pin, err}
		}()
	}
	a, b := <-results, <-results
	require.NoError(t, a.err)
	require.NoError(t, b.err)
	require.Contains(t, []string{"first", "second"}, a.pin)
	require.Equal(t, a.pin, b.pin)

	saved, err := pb.FindRecordById("access", record.Id)
	require.NoError(t, err)
	var cfg struct {
		domain.AccessConfigForSSH
		Extra string `json:"extra"`
	}
	require.NoError(t, saved.UnmarshalJSONField("config", &cfg))
	require.Equal(t, "preserve", cfg.Extra)
	require.Len(t, cfg.JumpServers, 1)
	require.Equal(t, "jump-key", cfg.JumpServers[0].HostKeyFingerprint)
	require.Equal(t, "strict", cfg.JumpServers[0].HostKeyVerification)
	require.Equal(t, "strict", cfg.HostKeyVerification)
	require.Equal(t, a.pin, cfg.HostKeyFingerprint)
}
