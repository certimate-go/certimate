package migrations

import (
	"ganigeorgiev.com/pocketbase/pocketbase/core"
	m "ganigeorgiev.com/pocketbase/pocketbase/migrations"

	"github.com/certimate-go/certimate/internal/domain"
)

const certificateSummaryView = `
	WITH expiry_settings AS (
		SELECT CAST(json_extract(content, '$.certificatesWarningDaysBeforeExpire') AS INTEGER) AS days
		FROM settings WHERE name = 'persistence'
	), clock AS (
		SELECT strftime('%Y-%m-%d %H:%M:%fZ', 'now') AS now,
			strftime('%Y-%m-%d %H:%M:%fZ', 'now', printf('+%d days',
				COALESCE((SELECT days FROM expiry_settings WHERE days > 0), 21))) AS cutoff
	)
	SELECT c.id, c.source, c.serialNumber, c.subjectName, c.subjectAltNames,
		c.issuerOrg, c.keyAlgorithm, c.validationPolicy, c.validityNotBefore, c.validityNotAfter,
		c.isRevoked, c.workflowRef, c.created,
		CAST(COALESCE(w.name, '') AS TEXT) AS workflowName,
		CAST(CASE
			WHEN c.validityNotAfter <= clock.now THEN 'expired'
			WHEN c.validityNotAfter <= clock.cutoff AND c.isRevoked = 0 THEN 'expiringSoon'
			ELSE ''
		END AS TEXT) AS expiryState,
		CAST(COALESCE((
			SELECT r.id FROM certificate r
			WHERE c.source = 'request' AND c.workflowRef <> '' AND c.workflowNodeId <> ''
				AND c.keyAlgorithm <> '' AND trim(c.subjectAltNames, '; ') <> ''
				AND r.source = c.source AND r.workflowRef = c.workflowRef AND r.workflowNodeId = c.workflowNodeId
				AND r.keyAlgorithm = c.keyAlgorithm AND r.created > c.created
				AND r.deleted = '' AND r.isRevoked = 0
				AND r.validityNotBefore <> '' AND r.validityNotBefore <= clock.now
				AND r.validityNotAfter > clock.now AND r.validityNotAfter > c.validityNotAfter
				AND (r.subjectAltNames = c.subjectAltNames OR (
					NOT EXISTS (
						SELECT lower(trim(value)) FROM json_each('[' || replace(json_quote(c.subjectAltNames), ';', '","') || ']')
						EXCEPT
						SELECT lower(trim(value)) FROM json_each('[' || replace(json_quote(r.subjectAltNames), ';', '","') || ']')
					) AND NOT EXISTS (
						SELECT lower(trim(value)) FROM json_each('[' || replace(json_quote(r.subjectAltNames), ';', '","') || ']')
						EXCEPT
						SELECT lower(trim(value)) FROM json_each('[' || replace(json_quote(c.subjectAltNames), ';', '","') || ']')
					)
				))
			ORDER BY r.created DESC, r.id DESC
			LIMIT 1
		), '') AS TEXT) AS replacementId
	FROM certificate c
	LEFT JOIN workflow w ON w.id = c.workflowRef
	CROSS JOIN clock
	WHERE c.deleted = ''
`

const workflowCertificateExpiryView = `
	SELECT w.id, (
		WITH RECURSIVE enabled_nodes(node) AS (
			SELECT root.value FROM json_each(w.graphContent, '$.nodes') root
			WHERE COALESCE(json_extract(root.value, '$.data.disabled'), 0) = 0
			UNION ALL
			SELECT child.value FROM enabled_nodes parent, json_each(parent.node, '$.blocks') child
			WHERE COALESCE(json_extract(child.value, '$.data.disabled'), 0) = 0
		)
		SELECT json_group_array(json_object(
			'certificateId', c.id,
			'nodeId', c.workflowNodeId,
			'nodeName', COALESCE(json_extract(n.node, '$.data.name'), ''),
			'subjectName', c.subjectName,
			'subjectAltNames', c.subjectAltNames,
			'validityNotAfter', replace(c.validityNotAfter, ' ', 'T'),
			'isRevoked', json(CASE WHEN c.isRevoked = 1 THEN 'true' ELSE 'false' END)
		) ORDER BY c.validityNotAfter, c.workflowNodeId)
		FROM enabled_nodes n
		JOIN certificate c ON c.id = (
			SELECT latest.id FROM certificate latest
			WHERE latest.workflowRef = w.id AND latest.workflowNodeId = json_extract(n.node, '$.id')
				AND latest.source = CASE json_extract(n.node, '$.type')
					WHEN 'bizApply' THEN 'request'
					WHEN 'bizUpload' THEN 'upload'
				END
				AND latest.deleted = ''
			ORDER BY latest.created DESC, latest.id DESC
			LIMIT 1
		)
		WHERE c.validityNotAfter <> ''
	) AS certificates
	FROM workflow w
	WHERE w.hasContent = 1
`

func init() {
	m.Register(func(app core.App) error {
		certificates := core.NewViewCollection(domain.CollectionNameCertificateSummary)
		certificates.ViewQuery = certificateSummaryView
		if err := app.Save(certificates); err != nil {
			return err
		}

		workflowExpiries := core.NewViewCollection(domain.CollectionNameWorkflowCertificateExpiry)
		workflowExpiries.ViewQuery = workflowCertificateExpiryView
		return app.Save(workflowExpiries)
	}, func(app core.App) error {
		for _, name := range []string{domain.CollectionNameWorkflowCertificateExpiry, domain.CollectionNameCertificateSummary} {
			view, err := app.FindCollectionByNameOrId(name)
			if err != nil {
				return err
			}
			if err := app.Delete(view); err != nil {
				return err
			}
		}
		return nil
	})
}
