package repository

import (
	"fmt"
	"net"
	"strconv"

	"github.com/pocketbase/pocketbase/core"

	"github.com/certimate-go/certimate/internal/app"
	"github.com/certimate-go/certimate/internal/domain"
	xmaps "github.com/certimate-go/certimate/pkg/utils/maps"
)

type SSHHostKeyStore struct {
	pb       core.App
	accessId string
	jump     int
}

// NewSSHHostKeyStore 绑定授权中的一台服务器。jump 为 0 表示目标机，跳板机从 1 开始编号。
func NewSSHHostKeyStore(accessId string, jump int) *SSHHostKeyStore {
	return &SSHHostKeyStore{pb: app.GetApp(), accessId: accessId, jump: jump}
}

func (s *SSHHostKeyStore) LoadOrStoreHostKey(address, fingerprint string) (string, error) {
	var stored string
	err := s.pb.RunInTransaction(func(tx core.App) error {
		record, err := tx.FindRecordById(domain.CollectionNameAccess, s.accessId)
		if err != nil {
			return fmt.Errorf("failed to load SSH access: %w", err)
		}
		if record.GetString("provider") != string(domain.AccessProviderTypeSSH) || !record.GetDateTime("deleted").IsZero() {
			return domain.ErrRecordNotFound
		}
		var config map[string]any
		if err := record.UnmarshalJSONField("config", &config); err != nil {
			return err
		}
		server := config
		if s.jump != 0 {
			jumps, _ := config["jumpServers"].([]any)
			if s.jump < 1 || s.jump > len(jumps) {
				return fmt.Errorf("SSH jump server %d no longer exists", s.jump)
			}
			server, _ = jumps[s.jump-1].(map[string]any)
		}
		var current domain.SSHServerConfig
		if err := xmaps.Populate(server, &current); err != nil {
			return err
		}
		port := current.Port
		if port == 0 {
			port = 22
		}
		if net.JoinHostPort(current.Host, strconv.Itoa(int(port))) != address {
			return fmt.Errorf("SSH access address changed while connecting to %s", address)
		}
		if current.HostKeyFingerprint != "" {
			stored = current.HostKeyFingerprint
			return nil
		}
		if current.HostKeyVerification != "tofu" {
			return fmt.Errorf("SSH access no longer allows first use for %s", address)
		}
		server["hostKeyFingerprint"] = fingerprint
		server["hostKeyVerification"] = "strict"
		record.Set("config", config)
		if err := tx.Save(record); err != nil {
			return fmt.Errorf("failed to save SSH host key for %s: %w", address, err)
		}
		stored = fingerprint
		return nil
	})
	return stored, err
}
