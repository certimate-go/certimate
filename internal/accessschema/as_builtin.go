package accessschema

import (
	"github.com/certimate-go/certimate/internal/domain"
	ps "github.com/certimate-go/certimate/internal/providerschema"
)

func init() {
	ps.New(string(domain.AccessProviderTypeACMECA), ps.CategoryAccess).
		Field("endpoint", ps.ValueTypeText,
			ps.LabelKey("access.form.acmeca_endpoint.label"),
			ps.PlaceholderKey("access.form.acmeca_endpoint.placeholder"),
			ps.TooltipKey("access.form.acmeca_endpoint.tooltip"),
			ps.TooltipHtml(),
			ps.Default("https://example.com/acme/directory"),
			ps.Validate(ps.ValidatorURL),
			ps.Required(),
		).
		Field("eabKid", ps.ValueTypeText,
			ps.LabelKey("access.form.acmeca_eab_kid.label"),
			ps.PlaceholderKey("access.form.acmeca_eab_kid.placeholder"),
			ps.AllowClear(),
		).
		Field("eabHmacKey", ps.ValueTypeSecret,
			ps.LabelKey("access.form.acmeca_eab_hmac_key.label"),
			ps.PlaceholderKey("access.form.acmeca_eab_hmac_key.placeholder"),
			ps.AllowClear(),
			ps.Secret(),
		).
		MustRegister()

	ps.New(string(domain.AccessProviderTypeAWS), ps.CategoryAccess).
		Field("authMethod", ps.ValueTypeRadio,
			ps.LabelKey("access.form.aws_auth_method.label"),
			ps.ExtraKey("access.form.aws_auth_method.option.imds.guide"),
			ps.ExtraHtml(),
			ps.ExtraWhen("authMethod", "imds"),
			ps.OptionsWith(
				ps.Option{Value: "accesskey", LabelKey: "access.form.aws_auth_method.option.accesskey.label"},
				ps.Option{Value: "imds", LabelKey: "access.form.aws_auth_method.option.imds.label"},
			),
			ps.Default("accesskey"),
			ps.Required(),
		).
		Field("accessKeyId", ps.ValueTypeText,
			ps.LabelKey("access.form.aws_access_key_id.label"),
			ps.PlaceholderKey("access.form.aws_access_key_id.placeholder"),
			ps.TooltipKey("access.form.aws_access_key_id.tooltip"),
			ps.TooltipHtml(),
			ps.VisibleWhen("authMethod").Equals("accesskey"),
			ps.Required(),
		).
		Field("secretAccessKey", ps.ValueTypeSecret,
			ps.LabelKey("access.form.aws_secret_access_key.label"),
			ps.PlaceholderKey("access.form.aws_secret_access_key.placeholder"),
			ps.TooltipKey("access.form.aws_secret_access_key.tooltip"),
			ps.TooltipHtml(),
			ps.VisibleWhen("authMethod").Equals("accesskey"),
			ps.Secret(),
			ps.Required(),
		).
		MustRegister()

	requireEAB(ps.New(string(domain.AccessProviderTypeActalisSSL), ps.CategoryAccess).
		Notice("access.form.actalisssl_eab.guide")).
		MustRegister()

	ps.New(string(domain.AccessProviderTypeAliyun), ps.CategoryAccess).
		Field("accessKeyId", ps.ValueTypeText,
			ps.LabelKey("access.form.aliyun_access_key_id.label"),
			ps.PlaceholderKey("access.form.aliyun_access_key_id.placeholder"),
			ps.TooltipKey("access.form.aliyun_access_key_id.tooltip"),
			ps.TooltipHtml(),
			ps.Secret(),
			ps.Required(),
		).
		Field("accessKeySecret", ps.ValueTypeText,
			ps.LabelKey("access.form.aliyun_access_key_secret.label"),
			ps.PlaceholderKey("access.form.aliyun_access_key_secret.placeholder"),
			ps.TooltipKey("access.form.aliyun_access_key_secret.tooltip"),
			ps.TooltipHtml(),
			ps.Secret(),
			ps.Required(),
		).
		Field("resourceGroupId", ps.ValueTypeText,
			ps.LabelKey("access.form.aliyun_resource_group_id.label"),
			ps.PlaceholderKey("access.form.aliyun_resource_group_id.placeholder"),
			ps.TooltipKey("access.form.aliyun_resource_group_id.tooltip"),
			ps.TooltipHtml(),
		).
		MustRegister()

	ps.New(string(domain.AccessProviderTypeAzure), ps.CategoryAccess).
		Field("tenantId", ps.ValueTypeText,
			ps.LabelKey("access.form.azure_tenant_id.label"),
			ps.PlaceholderKey("access.form.azure_tenant_id.placeholder"),
			ps.TooltipKey("access.form.azure_tenant_id.tooltip"),
			ps.TooltipHtml(),
			ps.Required(),
		).
		Field("clientId", ps.ValueTypeText,
			ps.LabelKey("access.form.azure_client_id.label"),
			ps.PlaceholderKey("access.form.azure_client_id.placeholder"),
			ps.TooltipKey("access.form.azure_client_id.tooltip"),
			ps.TooltipHtml(),
			ps.Required(),
		).
		Field("clientSecret", ps.ValueTypeSecret,
			ps.LabelKey("access.form.azure_client_secret.label"),
			ps.PlaceholderKey("access.form.azure_client_secret.placeholder"),
			ps.TooltipKey("access.form.azure_client_secret.tooltip"),
			ps.TooltipHtml(),
			ps.Secret(),
			ps.Required(),
		).
		Field("subscriptionId", ps.ValueTypeText,
			ps.LabelKey("access.form.azure_subscription_id.label"),
			ps.PlaceholderKey("access.form.azure_subscription_id.placeholder"),
			ps.TooltipKey("access.form.azure_subscription_id.tooltip"),
			ps.TooltipHtml(),
			ps.AllowClear(),
		).
		Field("resourceGroupName", ps.ValueTypeText,
			ps.LabelKey("access.form.azure_resource_group_name.label"),
			ps.PlaceholderKey("access.form.azure_resource_group_name.placeholder"),
			ps.TooltipKey("access.form.azure_resource_group_name.tooltip"),
			ps.TooltipHtml(),
			ps.AllowClear(),
		).
		Field("cloudName", ps.ValueTypeAutocomplete,
			ps.LabelKey("access.form.azure_cloud_name.label"),
			ps.PlaceholderKey("access.form.azure_cloud_name.placeholder"),
			ps.TooltipKey("access.form.azure_cloud_name.tooltip"),
			ps.TooltipHtml(),
			ps.Options("public", "azureusgovernment", "azurechina"),
		).
		MustRegister()

	ps.New(string(domain.AccessProviderTypeCloudflare), ps.CategoryAccess).
		Field("apiToken", ps.ValueTypeSecret,
			ps.LabelKey("access.form.cloudflare_api_token.label"),
			ps.PlaceholderKey("access.form.cloudflare_api_token.placeholder"),
			ps.TooltipKey("access.form.cloudflare_api_token.tooltip"),
			ps.TooltipHtml(),
			ps.Secret(),
			ps.Required(),
		).
		Field("apiTokenForZone", ps.ValueTypeSecret,
			ps.LabelKey("access.form.cloudflare_api_token_for_zone.label"),
			ps.PlaceholderKey("access.form.cloudflare_api_token_for_zone.placeholder"),
			ps.TooltipKey("access.form.cloudflare_api_token_for_zone.tooltip"),
			ps.ExtraKey("access.form.cloudflare_api_token_for_zone.help"),
			ps.TooltipHtml(),
			ps.ExtraHtml(),
			ps.AllowClear(),
			ps.Secret(),
		).
		MustRegister()

	requireEAB(ps.New(string(domain.AccessProviderTypeDigiCert), ps.CategoryAccess).
		Notice("access.form.digicert_eab.guide")).
		MustRegister()

	ps.New(string(domain.AccessProviderTypeEmail), ps.CategoryAccess).
		Field("smtpHost", ps.ValueTypeText,
			ps.LabelKey("access.form.email_smtp_host.label"),
			ps.PlaceholderKey("access.form.email_smtp_host.placeholder"),
			ps.Validate(ps.ValidatorHostname),
			ps.Required(),
		).
		Field("smtpPort", ps.ValueTypeNumber,
			ps.LabelKey("access.form.email_smtp_port.label"),
			ps.PlaceholderKey("access.form.email_smtp_port.placeholder"),
			ps.Default(465),
			ps.Min(1),
			ps.Max(65535),
			ps.Validate(ps.ValidatorPort),
			ps.Required(),
		).
		Field("smtpTls", ps.ValueTypeSwitch,
			ps.LabelKey("access.form.email_smtp_tls.label"),
			ps.PlaceholderKey("access.form.email_smtp_tls.placeholder"),
			ps.Default(true),
		).
		Field("allowInsecureConnections", ps.ValueTypeSwitch,
			ps.LabelKey("access.form.shared_allow_insecure_conns.label"),
			ps.VisibleWhen("smtpTls").Equals("true"),
		).
		Field("username", ps.ValueTypeText,
			ps.LabelKey("access.form.email_username.label"),
			ps.PlaceholderKey("access.form.email_username.placeholder"),
		).
		Field("password", ps.ValueTypeSecret,
			ps.LabelKey("access.form.email_password.label"),
			ps.PlaceholderKey("access.form.email_password.placeholder"),
			ps.Secret(),
		).
		Field("senderAddress", ps.ValueTypeText,
			ps.LabelKey("access.form.email_sender_address.label"),
			ps.PlaceholderKey("access.form.email_sender_address.placeholder"),
			ps.AllowClear(),
			ps.InputType("email"),
			ps.Validate(ps.ValidatorEmail),
			ps.Required(),
		).
		Field("senderName", ps.ValueTypeText,
			ps.LabelKey("access.form.email_sender_name.label"),
			ps.PlaceholderKey("access.form.email_sender_name.placeholder"),
			ps.AllowClear(),
		).
		Field("receiverAddress", ps.ValueTypeText,
			ps.LabelKey("access.form.email_receiver_address.label"),
			ps.PlaceholderKey("access.form.email_receiver_address.placeholder"),
			ps.ExtraKey("access.form.email_receiver_address.help"),
			ps.AllowClear(),
			ps.InputType("email"),
			ps.Validate(ps.ValidatorEmail),
		).
		MustRegister()

	ps.New(string(domain.AccessProviderTypeFTP), ps.CategoryAccess).
		Field("host", ps.ValueTypeText,
			ps.LabelKey("access.form.ftp_host.label"),
			ps.PlaceholderKey("access.form.ftp_host.placeholder"),
			ps.Default("127.0.0.1"),
			ps.Validate(ps.ValidatorHostname),
			ps.Required(),
		).
		Field("port", ps.ValueTypeNumber,
			ps.LabelKey("access.form.ftp_port.label"),
			ps.PlaceholderKey("access.form.ftp_port.placeholder"),
			ps.Default(21),
			ps.Min(1),
			ps.Max(65535),
			ps.Validate(ps.ValidatorPort),
			ps.Required(),
		).
		Field("username", ps.ValueTypeText,
			ps.LabelKey("access.form.ftp_username.label"),
			ps.PlaceholderKey("access.form.ftp_username.placeholder"),
			ps.Required(),
		).
		Field("password", ps.ValueTypeSecret,
			ps.LabelKey("access.form.ftp_password.label"),
			ps.PlaceholderKey("access.form.ftp_password.placeholder"),
			ps.Secret(),
			ps.Required(),
		).
		MustRegister()

	requireEAB(ps.New(string(domain.AccessProviderTypeGlobalSignAtlas), ps.CategoryAccess).
		Notice("access.form.globalsignatlas_eab.guide")).
		MustRegister()

	requireEAB(ps.New(string(domain.AccessProviderTypeGoogleTrustServices), ps.CategoryAccess).
		Notice("access.form.googletrustservices_eab.guide")).
		MustRegister()

	requireEAB(ps.New(string(domain.AccessProviderTypeLiteSSL), ps.CategoryAccess).
		Notice("access.form.litessl_eab.guide")).
		MustRegister()

	ps.New(string(domain.AccessProviderTypeS3), ps.CategoryAccess).
		Field("endpoint", ps.ValueTypeText,
			ps.LabelKey("access.form.s3_endpoint.label"),
			ps.PlaceholderKey("access.form.s3_endpoint.placeholder"),
			ps.ExtraKey("access.form.s3_endpoint.help"),
			ps.ExtraHtml(),
			ps.Validate(ps.ValidatorHostnameOrURL),
			ps.Required(),
		).
		Field("accessKey", ps.ValueTypeText,
			ps.LabelKey("access.form.s3_access_key.label"),
			ps.PlaceholderKey("access.form.s3_access_key.placeholder"),
			ps.Required(),
		).
		Field("secretKey", ps.ValueTypeSecret,
			ps.LabelKey("access.form.s3_secret_key.label"),
			ps.PlaceholderKey("access.form.s3_secret_key.placeholder"),
			ps.Secret(),
			ps.Required(),
		).
		Field("signatureVersion", ps.ValueTypeSelect,
			ps.LabelKey("access.form.s3_signature_version.label"),
			ps.PlaceholderKey("access.form.s3_signature_version.placeholder"),
			ps.Options("v2", "v4"),
			ps.Default("v4"),
			ps.Required(),
		).
		Field("usePathStyle", ps.ValueTypeSwitch,
			ps.LabelKey("access.form.s3_use_path_style.label"),
			ps.TooltipKey("access.form.s3_use_path_style.tooltip"),
			ps.TooltipHtml(),
		).
		Field("allowInsecureConnections", ps.ValueTypeSwitch,
			ps.LabelKey("access.form.shared_allow_insecure_conns.label"),
		).
		MustRegister()

	ps.New(string(domain.AccessProviderTypeSSH), ps.CategoryAccess).
		Field("host", ps.ValueTypeText,
			ps.LabelKey("access.form.ssh_host.label"),
			ps.PlaceholderKey("access.form.ssh_host.placeholder"),
			ps.Default("127.0.0.1"),
			ps.Validate(ps.ValidatorHostname),
			ps.Required(),
		).
		Field("port", ps.ValueTypeNumber,
			ps.LabelKey("access.form.ssh_port.label"),
			ps.PlaceholderKey("access.form.ssh_port.placeholder"),
			ps.Default(22),
			ps.Min(1),
			ps.Max(65535),
			ps.Validate(ps.ValidatorPort),
			ps.Required(),
		).
		Field("authMethod", ps.ValueTypeRadio,
			ps.LabelKey("access.form.ssh_auth_method.label"),
			ps.OptionsWith(
				ps.Option{Value: "none", LabelKey: "access.form.ssh_auth_method.option.none.label"},
				ps.Option{Value: "password", LabelKey: "access.form.ssh_auth_method.option.password.label"},
				ps.Option{Value: "key", LabelKey: "access.form.ssh_auth_method.option.key.label"},
			),
			ps.Default("password"),
			ps.Required(),
		).
		Field("username", ps.ValueTypeText,
			ps.LabelKey("access.form.ssh_username.label"),
			ps.PlaceholderKey("access.form.ssh_username.placeholder"),
			ps.Default("root"),
			ps.Required(),
		).
		Field("password", ps.ValueTypeSecret,
			ps.LabelKey("access.form.ssh_password.label"),
			ps.PlaceholderKey("access.form.ssh_password.placeholder"),
			ps.VisibleWhen("authMethod").Equals("password"),
			ps.Secret(),
			ps.Required(),
		).
		Field("key", ps.ValueTypeFileText,
			ps.LabelKey("access.form.ssh_key.label"),
			ps.PlaceholderKey("access.form.ssh_key.placeholder"),
			ps.VisibleWhen("authMethod").Equals("key"),
			ps.MaxLength(20480),
			ps.Secret(),
			ps.Required(),
		).
		Field("keyPassphrase", ps.ValueTypeSecret,
			ps.LabelKey("access.form.ssh_key_passphrase.label"),
			ps.PlaceholderKey("access.form.ssh_key_passphrase.placeholder"),
			ps.AllowClear(),
			ps.VisibleWhen("authMethod").Equals("key"),
			ps.Secret(),
		).
		Field("keyCertificate", ps.ValueTypeFileText,
			ps.LabelKey("access.form.ssh_key_certificate.label"),
			ps.PlaceholderKey("access.form.ssh_key_certificate.placeholder"),
			ps.AllowClear(),
			ps.VisibleWhen("authMethod").Equals("key"),
			ps.MaxLength(20480),
			ps.Validate(ps.ValidatorRegex, ps.WithParam("pattern", "-cert-v01@openssh.com")),
		).
		Field("hostKeyCheckPolicy", ps.ValueTypeRadio,
			ps.LabelKey("access.form.ssh_host_key_check_policy.label"),
			ps.OptionsWith(
				ps.Option{Value: "none", LabelKey: "access.form.ssh_host_key_check_policy.option.none.label"},
				ps.Option{Value: "strict", LabelKey: "access.form.ssh_host_key_check_policy.option.strict.label"},
			),
			ps.Default("none"),
			ps.Required(),
		).
		Field("hostKey", ps.ValueTypeFileText,
			ps.LabelKey("access.form.ssh_host_key.label"),
			ps.PlaceholderKey("access.form.ssh_host_key.placeholder"),
			ps.TooltipKey("access.form.ssh_host_key.tooltip"),
			ps.TooltipHtml(),
			ps.VisibleWhen("hostKeyCheckPolicy").Equals("strict"),
			ps.Validate(ps.ValidatorRegex, ps.WithParam("pattern", "^(ssh-|ecdsa-|sk-)[\\w.@+-]+[ \\t]+[A-Za-z0-9+/]+={0,2}([ \\t]+.*)?$")),
			ps.Required(),
		).
		Repeat("jumpServers", "access.form.ssh_jump_servers.label").
		MustRegister()

	requireEAB(ps.New(string(domain.AccessProviderTypeSSLCOM), ps.CategoryAccess).
		Notice("access.form.sslcom_eab.guide")).
		MustRegister()

	requireEAB(ps.New(string(domain.AccessProviderTypeSectigo), ps.CategoryAccess).
		Notice("access.form.sectigo_eab.guide").
		Field("validationType", ps.ValueTypeSelect,
			ps.LabelKey("access.form.sectigo_validation_type.label"),
			ps.PlaceholderKey("access.form.sectigo_validation_type.placeholder"),
			ps.OptionsWith(
				ps.Option{Value: "dv", LabelKey: "access.form.sectigo_validation_type.option.dv.label"},
				ps.Option{Value: "ov", LabelKey: "access.form.sectigo_validation_type.option.ov.label"},
				ps.Option{Value: "ev", LabelKey: "access.form.sectigo_validation_type.option.ev.label"},
			),
			ps.Default("dv"),
			ps.Required(),
		)).
		MustRegister()

	ps.New(string(domain.AccessProviderTypeTencentCloud), ps.CategoryAccess).
		Field("secretId", ps.ValueTypeText,
			ps.LabelKey("access.form.tencentcloud_secret_id.label"),
			ps.PlaceholderKey("access.form.tencentcloud_secret_id.placeholder"),
			ps.TooltipKey("access.form.tencentcloud_secret_id.tooltip"),
			ps.TooltipHtml(),
			ps.Required(),
		).
		Field("secretKey", ps.ValueTypeSecret,
			ps.LabelKey("access.form.tencentcloud_secret_key.label"),
			ps.PlaceholderKey("access.form.tencentcloud_secret_key.placeholder"),
			ps.TooltipKey("access.form.tencentcloud_secret_key.tooltip"),
			ps.TooltipHtml(),
			ps.Secret(),
			ps.Required(),
		).
		Field("projectId", ps.ValueTypeText,
			ps.NumericValue("positiveInteger"),
			ps.LabelKey("access.form.tencentcloud_project_id.label"),
			ps.PlaceholderKey("access.form.tencentcloud_project_id.placeholder"),
			ps.TooltipKey("access.form.tencentcloud_project_id.tooltip"),
			ps.TooltipHtml(),
			ps.AllowClear(),
			ps.Validate(ps.ValidatorPositiveInteger),
		).
		MustRegister()

	ps.New(string(domain.AccessProviderTypeWebhook), ps.CategoryAccess).
		Field("url", ps.ValueTypeText,
			ps.LabelKey("access.form.webhook_url.label"),
			ps.PlaceholderKey("access.form.webhook_url.placeholder"),
			ps.Validate(ps.ValidatorURL),
			ps.Required(),
		).
		Field("method", ps.ValueTypeSelect,
			ps.LabelKey("access.form.webhook_method.label"),
			ps.PlaceholderKey("access.form.webhook_method.placeholder"),
			ps.Options("GET", "POST", "PUT", "PATCH", "DELETE"),
			ps.Default("POST"),
			ps.Required(),
		).
		Field("headers", ps.ValueTypeCode,
			ps.LabelKey("access.form.webhook_headers.label"),
			ps.PlaceholderKey("access.form.webhook_headers.placeholder"),
			ps.TooltipKey("access.form.webhook_headers.tooltip"),
			ps.TooltipHtml(),
			ps.Default("Content-Type: application/json"),
			ps.Validate(ps.ValidatorHeaders),
			ps.Widget("httpHeaders"),
		).
		Field("data", ps.ValueTypeCode,
			ps.LabelKey("access.form.webhook_data.label"),
			ps.PlaceholderKey("access.form.webhook_data.placeholder"),
			ps.ExtraKey("access.form.webhook_data.help"),
			ps.Validate(ps.ValidatorJsonObject),
			ps.Widget("webhookBody"),
			ps.Language("json"),
		).
		Field("allowInsecureConnections", ps.ValueTypeSwitch,
			ps.LabelKey("access.form.shared_allow_insecure_conns.label"),
			ps.Default(false),
		).
		MustRegister()

	ps.New(string(domain.AccessProviderTypeZeroSSL), ps.CategoryAccess).
		Notice("access.form.zerossl_eab.guide").
		Field("eabKid", ps.ValueTypeText,
			ps.LabelKey("access.form.shared_acme_eab_kid.label"),
			ps.PlaceholderKey("access.form.shared_acme_eab_kid.placeholder"),
			ps.AllowClear(),
			ps.RequiredWhen("eabHmacKey").Present(),
		).
		Field("eabHmacKey", ps.ValueTypeSecret,
			ps.LabelKey("access.form.shared_acme_eab_hmac_key.label"),
			ps.PlaceholderKey("access.form.shared_acme_eab_hmac_key.placeholder"),
			ps.AllowClear(),
			ps.RequiredWhen("eabKid").Present(),
			ps.Secret(),
		).
		MustRegister()
}

func requireEAB(b *ps.Builder) *ps.Builder {
	return b.Field("eabKid", ps.ValueTypeText,
		ps.LabelKey("access.form.shared_acme_eab_kid.label"),
		ps.PlaceholderKey("access.form.shared_acme_eab_kid.placeholder"),
		ps.Required(),
	).
		Field("eabHmacKey", ps.ValueTypeSecret,
			ps.LabelKey("access.form.shared_acme_eab_hmac_key.label"),
			ps.PlaceholderKey("access.form.shared_acme_eab_hmac_key.placeholder"),
			ps.Secret(),
			ps.Required(),
		)
}
