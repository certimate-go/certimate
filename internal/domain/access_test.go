package domain_test

import (
	"testing"

	"github.com/certimate-go/certimate/internal/domain"
	xmaps "github.com/certimate-go/certimate/pkg/utils/maps"
)

func TestPopulateSSHAccessConfig(t *testing.T) {
	config := map[string]any{
		"host":               "192.0.2.1",
		"port":               float64(2222),
		"authMethod":         "key",
		"username":           "deploy",
		"key":                "target-key",
		"hostKeyCheckPolicy": "strict",
		"hostKey":            "target-host-key",
		"jumpServers": []any{
			map[string]any{"host": "192.0.2.2", "port": "2200", "username": "jump"},
		},
	}

	var got domain.AccessConfigForSSH
	if err := xmaps.Populate(config, &got); err != nil {
		t.Fatal(err)
	}

	want := domain.AccessConfigForSSHServerConfig{
		Host:               "192.0.2.1",
		Port:               2222,
		AuthMethod:         "key",
		Username:           "deploy",
		Key:                "target-key",
		HostKeyCheckPolicy: "strict",
		HostKey:            "target-host-key",
	}
	if got.AccessConfigForSSHServerConfig != want {
		t.Errorf("target = %+v, want %+v", got.AccessConfigForSSHServerConfig, want)
	}
	jump := domain.AccessConfigForSSHServerConfig{Host: "192.0.2.2", Port: 2200, Username: "jump"}
	if len(got.JumpServers) != 1 || got.JumpServers[0] != jump {
		t.Errorf("jumpServers = %+v, want [%+v]", got.JumpServers, jump)
	}
}
