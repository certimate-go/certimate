package migrations

import (
	"errors"

	"github.com/pocketbase/pocketbase/core"
	m "github.com/pocketbase/pocketbase/migrations"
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

				switch provider {
				case "ssh":
					{
						if _, ok := config["hostKeyCheckPolicy"]; !ok {
							config["hostKeyCheckPolicy"] = "none"
							record.Set("config", config)
							changed = true
						}
					}
				case "godaddy":
					{
						if _, ok := config["authMethod"]; !ok {
							config["authMethod"] = "apikey"
							record.Set("config", config)
							changed = true
						}
					}
				}

				if changed {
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
