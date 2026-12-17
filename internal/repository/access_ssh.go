package repository

import (
	"fmt"
	"net"
	"strconv"

	"ganigeorgiev.com/pocketbase/pocketbase/core"

	"github.com/certimate-go/certimate/internal/app"
	"github.com/certimate-go/certimate/internal/domain"
	xmaps "github.com/certimate-go/certimate/pkg/utils/maps"
)

type SSHHostKeyRepository struct {
	pb core.App
}

func NewSSHHostKeyRepository() *SSHHostKeyRepository {
	return &SSHHostKeyRepository{pb: app.GetApp()}
}

// LoadOrStoreHostKey 返回已保存的指纹，首次连接时原子地写入指纹。jump 为 0 表示目标机，跳板机从 1 开始编号。
func (r *SSHHostKeyRepository) LoadOrStoreHostKey(accessId string, jump int, address, fingerprint string) (string, error) {
	var stored string
	err := r.pb.RunInTransaction(func(tx core.App) error {
		record, err := tx.FindRecordById(domain.CollectionNameAccess, accessId)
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
		if jump != 0 {
			jumps, _ := config["jumpServers"].([]any)
			if jump < 1 || jump > len(jumps) {
				return fmt.Errorf("SSH jump server %d no longer exists", jump)
			}
			server, _ = jumps[jump-1].(map[string]any)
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
