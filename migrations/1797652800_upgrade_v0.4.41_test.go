package migrations

import (
	"testing"

	"ganigeorgiev.com/pocketbase/pocketbase/core"
	"github.com/stretchr/testify/require"
)

func TestUpgradeV0441Access(t *testing.T) {
	pb := core.NewBaseApp(core.BaseAppConfig{DataDir: t.TempDir()})
	require.NoError(t, pb.Bootstrap())
	t.Cleanup(func() { pb.ResetBootstrapState() })

	var legacy core.MigrationsList
	for _, m := range core.AppMigrations.Items() {
		if m.File < "1797652800_upgrade_v0.4.41.go" {
			legacy.Add(m)
		}
	}
	_, err := core.NewMigrationsRunner(pb, legacy).Up()
	require.NoError(t, err)
	collection, err := pb.FindCollectionByNameOrId("access")
	require.NoError(t, err)
	save := func(provider string, config map[string]any) string {
		record := core.NewRecord(collection)
		record.Set("provider", provider)
		record.Set("name", provider)
		record.Set("config", config)
		require.NoError(t, pb.Save(record))
		return record.Id
	}
	sshID := save("ssh", map[string]any{
		"hostKeyVerification": "strict", "hostKeyFingerprint": "legacy", "host": "target",
		"jumpServers": []any{
			map[string]any{"hostKeyFingerprint": "legacy"},
			map[string]any{"hostKeyCheckPolicy": "strict", "hostKey": "public key"},
			map[string]any{"hostKey": "public key"},
		},
	})
	godaddyID := save("godaddy", map[string]any{"apiKey": "original"})
	require.NoError(t, pb.RunAllMigrations())
	load := func(id string) map[string]any {
		record, err := pb.FindRecordById(collection, id)
		require.NoError(t, err)
		var config map[string]any
		require.NoError(t, record.UnmarshalJSONField("config", &config))
		return config
	}
	config := load(sshID)
	require.Equal(t, "none", config["hostKeyCheckPolicy"])
	require.Equal(t, "target", config["host"])
	jumps := config["jumpServers"].([]any)
	require.Equal(t, "none", jumps[0].(map[string]any)["hostKeyCheckPolicy"])
	require.Equal(t, "strict", jumps[1].(map[string]any)["hostKeyCheckPolicy"])
	require.Equal(t, "strict", jumps[2].(map[string]any)["hostKeyCheckPolicy"])
	require.Equal(t, map[string]any{"apiKey": "original", "authMethod": "apikey"}, load(godaddyID))
}
