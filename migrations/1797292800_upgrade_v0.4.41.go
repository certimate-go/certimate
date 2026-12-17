package migrations

import (
	"errors"

	"github.com/pocketbase/dbx"
	"github.com/pocketbase/pocketbase/core"
	m "github.com/pocketbase/pocketbase/migrations"
)

func init() {
	m.Register(func(app core.App) error {
		tracer := NewTracer("v0.4.41")
		tracer.Printf("go ...")

		// update collection `access`
		//   - enable trust on first use for legacy SSH hosts and jump servers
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

				tracer.Printf("record #%s in collection '%s' updated", record.Id, record.Collection().Name)
			}
		}

		tracer.Printf("done")
		return nil
	}, func(app core.App) error {
		return errors.ErrUnsupported
	})
}
