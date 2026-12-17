package migrations

import (
	"errors"

	"ganigeorgiev.com/pocketbase/dbx"
	"ganigeorgiev.com/pocketbase/pocketbase/core"
	m "ganigeorgiev.com/pocketbase/pocketbase/migrations"
)

func init() {
	m.Register(func(app core.App) error {
		records, err := app.FindAllRecords("access", dbx.HashExp{"provider": "ssh"})
		if err != nil {
			return err
		}
		for _, record := range records {
			var config map[string]any
			if err := record.UnmarshalJSONField("config", &config); err != nil {
				return err
			}
			jumps, _ := config["jumpServers"].([]any)
			changed := false
			for _, entry := range append(jumps, config) {
				server, ok := entry.(map[string]any)
				if ok && server != nil && server["hostKeyVerification"] == nil && server["hostKeyFingerprint"] == nil {
					server["hostKeyVerification"] = "tofu"
					changed = true
				}
			}
			if changed {
				record.Set("config", config)
				if err := app.Save(record); err != nil {
					return err
				}
			}
		}
		return nil
	}, func(app core.App) error { return errors.ErrUnsupported })
}
