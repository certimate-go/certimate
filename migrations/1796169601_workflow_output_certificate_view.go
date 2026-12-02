package migrations

import (
	"ganigeorgiev.com/pocketbase/pocketbase/core"
	m "ganigeorgiev.com/pocketbase/pocketbase/migrations"
)

const workflowOutputCertificate = "workflow_output_certificate"

func init() {
	m.Register(func(app core.App) error {
		view := core.NewViewCollection(workflowOutputCertificate)
		view.ViewQuery = `
			SELECT c.id, c.source, c.serialNumber, c.subjectName, c.subjectAltNames,
				c.issuerOrg, c.keyAlgorithm, c.validationPolicy, c.validityNotBefore, c.validityNotAfter,
				c.isRevoked, c.workflowRef, c.created, c.workflowName, c.expiryState, c.replacementId
			FROM workflow_certificate_expiry w
			JOIN json_each(w.certificates) output
			JOIN certificate_summary c ON c.id = json_extract(output.value, '$.certificateId') AND c.workflowRef = w.id
		`
		return app.Save(view)
	}, func(app core.App) error {
		view, err := app.FindCollectionByNameOrId(workflowOutputCertificate)
		if err != nil {
			return err
		}
		return app.Delete(view)
	})
}
