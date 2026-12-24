package notifiers

import (
	"github.com/certimate-go/certimate/internal/domain"
	ps "github.com/certimate-go/certimate/internal/providerschema"
)

func init() {
	ps.New(string(domain.NotificationProviderTypeEmail), ps.CategoryNotify).
		Field("format", ps.ValueTypeSelect,
			ps.LabelKey("workflow_node.notify.form.email_format.label"),
			ps.PlaceholderKey("workflow_node.notify.form.email_format.placeholder"),
			ps.OptionsWith(
				ps.Option{Value: "plain", LabelKey: "workflow_node.notify.form.email_format.option.plain.label"},
				ps.Option{Value: "html", LabelKey: "workflow_node.notify.form.email_format.option.html.label"},
			),
			ps.Default("plain"),
		).
		Field("receiverAddress", ps.ValueTypeText,
			ps.LabelKey("workflow_node.notify.form.email_receiver_address.label"),
			ps.PlaceholderKey("workflow_node.notify.form.email_receiver_address.placeholder"),
			ps.ExtraKey("workflow_node.notify.form.email_receiver_address.help"),
			ps.AllowClear(),
			ps.InputType("email"),
			ps.Validate(ps.ValidatorEmail),
		).
		MustRegister()

	ps.New(string(domain.NotificationProviderTypeWebhook), ps.CategoryNotify).
		Field("headers", ps.ValueTypeCode,
			ps.LabelKey("access.form.webhook_headers.label"),
			ps.PlaceholderKey("access.form.webhook_headers.placeholder"),
			ps.TooltipKey("access.form.webhook_headers.tooltip"),
			ps.TooltipHtml(),
			ps.Validate(ps.ValidatorHeaders),
			ps.Widget("httpHeaders"),
			ps.Secret(),
		).
		Field("webhookData", ps.ValueTypeCode,
			ps.LabelKey("workflow_node.notify.form.webhook_data.label"),
			ps.PlaceholderKey("workflow_node.notify.form.webhook_data.placeholder"),
			ps.ExtraKey("workflow_node.notify.form.webhook_data.help"),
			ps.Validate(ps.ValidatorJsonObject),
			ps.Language("json"),
			ps.Widget("jsonBody"),
		).
		Field("timeout", ps.ValueTypeText,
			ps.NumericValue("positiveInteger"),
			ps.LabelKey("workflow_node.notify.form.webhook_timeout.label"),
			ps.PlaceholderKey("workflow_node.notify.form.webhook_timeout.placeholder"),
			ps.UnitKey("workflow_node.notify.form.webhook_timeout.unit"),
			ps.AllowClear(),
			ps.InputType("number"),
			ps.Validate(ps.ValidatorPositiveInteger),
		).
		MustRegister()
}
