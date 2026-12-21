package migrations

import (
	"errors"

	"ganigeorgiev.com/pocketbase/pocketbase/core"
	m "ganigeorgiev.com/pocketbase/pocketbase/migrations"
)

func init() {
	m.Register(func(app core.App) error {
		tracer := NewTracer("v0.4.41")
		tracer.Printf("go ...")

		// update collection `access`
		//   - modify field `config` schema
		{
			collection, err := app.FindCollectionByNameOrId("4yzbv8urny5ja1e")
			if err != nil {
				return err
			}

			records, err := app.FindAllRecords(collection)
			if err != nil {
				return err
			}

			for _, record := range records {
				changed := false

				provider := record.GetString("provider")
				config := make(map[string]any)
				if err := record.UnmarshalJSONField("config", &config); err != nil {
					return err
				}

				if config == nil {
					continue
				}

				switch provider {
				case "ssh":
					{
						changed = upgradeSSHHostKeyPolicy(config)
						jumps, _ := config["jumpServers"].([]any)
						for _, jump := range jumps {
							server, _ := jump.(map[string]any)
							if upgradeSSHHostKeyPolicy(server) {
								changed = true
							}
						}
					}
				case "godaddy":
					{
						if _, ok := config["authMethod"]; !ok {
							config["authMethod"] = "apikey"
							changed = true
						}
					}
				}

				if changed {
					record.Set("config", config)
					if err := app.Save(record); err != nil {
						return err
					}

					tracer.Printf("record #%s in collection '%s' updated", record.Id, collection.Name)
				}
			}
		}

		tracer.Printf("done")
		return nil
	}, func(app core.App) error {
		return errors.ErrUnsupported
	})
}

func upgradeSSHHostKeyPolicy(server map[string]any) bool {
	if server == nil {
		return false
	}
	if _, ok := server["hostKeyCheckPolicy"]; ok {
		return false
	}
	key, _ := server["hostKey"].(string)
	if key != "" {
		server["hostKeyCheckPolicy"] = "strict"
	} else {
		server["hostKeyCheckPolicy"] = "none"
	}
	return true
}
