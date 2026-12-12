package migrations

import (
	"errors"

	"github.com/pocketbase/pocketbase/core"
	m "github.com/pocketbase/pocketbase/migrations"
)

func init() {
	m.Register(func(app core.App) error {
		tracer := NewTracer("v0.4.40")
		tracer.Printf("go ...")

		// update collection `acme_accounts`
		//   - add field `eabKid`
		{
			collection, err := app.FindCollectionByNameOrId("012d7abbod1hwvr")
			if err != nil {
				return err
			}

			if collection.Fields.GetByName("eabKid") == nil {
				if err := collection.Fields.AddMarshaledJSONAt(7, []byte(`{
					"autogeneratePattern": "",
					"hidden": false,
					"id": "text1588152753",
					"max": 0,
					"min": 0,
					"name": "eabKid",
					"pattern": "",
					"presentable": false,
					"primaryKey": false,
					"required": false,
					"system": false,
					"type": "text"
				}`)); err != nil {
					return err
				}

				if err := app.Save(collection); err != nil {
					return err
				}

				tracer.Printf("collection '%s' updated", collection.Name)
			}
		}

		tracer.Printf("done")
		return nil
	}, func(app core.App) error {
		return errors.ErrUnsupported
	})
}
