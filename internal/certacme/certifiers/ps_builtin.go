package certifiers

import (
	"github.com/certimate-go/certimate/internal/domain"
	ps "github.com/certimate-go/certimate/internal/providerschema"
)

func init() {
	ps.New(string(domain.ACMEDns01ProviderTypeAWSLightsail), ps.CategoryApply).
		Field("region", ps.ValueTypeText,
			ps.LabelKey("workflow_node.apply.form.aws_lightsail_region.label"),
			ps.PlaceholderKey("workflow_node.apply.form.aws_lightsail_region.placeholder"),
			ps.TooltipKey("workflow_node.apply.form.aws_lightsail_region.tooltip"),
			ps.TooltipHtml(),
			ps.Default("us-east-1"),
			ps.Required(),
		).
		MustRegister()

	ps.New(string(domain.ACMEDns01ProviderTypeAWSRoute53), ps.CategoryApply).
		Field("region", ps.ValueTypeText,
			ps.LabelKey("workflow_node.apply.form.aws_route53_region.label"),
			ps.PlaceholderKey("workflow_node.apply.form.aws_route53_region.placeholder"),
			ps.TooltipKey("workflow_node.apply.form.aws_route53_region.tooltip"),
			ps.TooltipHtml(),
			ps.Default("us-east-1"),
			ps.Required(),
		).
		Field("hostedZoneId", ps.ValueTypeText,
			ps.LabelKey("workflow_node.apply.form.aws_route53_hosted_zone_id.label"),
			ps.PlaceholderKey("workflow_node.apply.form.aws_route53_hosted_zone_id.placeholder"),
			ps.TooltipKey("workflow_node.apply.form.aws_route53_hosted_zone_id.tooltip"),
			ps.ExtraKey("workflow_node.apply.form.aws_route53_hosted_zone_id.help"),
			ps.TooltipHtml(),
		).
		MustRegister()

	ps.New(string(domain.ACMEDns01ProviderTypeAliyunDNS), ps.CategoryApply).
		MustRegister()

	ps.New(string(domain.ACMEDns01ProviderTypeAliyunESA), ps.CategoryApply).
		Field("region", ps.ValueTypeText,
			ps.LabelKey("workflow_node.apply.form.aliyun_esa_region.label"),
			ps.PlaceholderKey("workflow_node.apply.form.aliyun_esa_region.placeholder"),
			ps.TooltipKey("workflow_node.apply.form.aliyun_esa_region.tooltip"),
			ps.TooltipHtml(),
			ps.Default("cn-hangzhou"),
			ps.Required(),
		).
		MustRegister()

	ps.New(string(domain.ACMEDns01ProviderTypeAzureDNS), ps.CategoryApply).
		MustRegister()

	ps.New(string(domain.ACMEDns01ProviderTypeCloudflare), ps.CategoryApply).
		MustRegister()

	ps.New(string(domain.ACMEHttp01ProviderTypeFTP), ps.CategoryApply).
		Field("webRootPath", ps.ValueTypeText,
			ps.LabelKey("workflow_node.apply.form.ftp_webroot_path.label"),
			ps.PlaceholderKey("workflow_node.apply.form.ftp_webroot_path.placeholder"),
			ps.TooltipKey("workflow_node.apply.form.ftp_webroot_path.tooltip"),
			ps.TooltipHtml(),
			ps.Default("/"),
			ps.Validate(ps.ValidatorRegex, ps.WithParam("pattern", "[/\\\\]$")),
			ps.Required(),
		).
		MustRegister()

	ps.New(string(domain.ACMEHttp01ProviderTypeLocal), ps.CategoryApply).
		Field("webRootPath", ps.ValueTypeText,
			ps.LabelKey("workflow_node.apply.form.local_webroot_path.label"),
			ps.PlaceholderKey("workflow_node.apply.form.local_webroot_path.placeholder"),
			ps.TooltipKey("workflow_node.apply.form.local_webroot_path.tooltip"),
			ps.TooltipHtml(),
			ps.Default("/var/www/html/"),
			ps.Validate(ps.ValidatorRegex, ps.WithParam("pattern", "[/\\\\]$")),
			ps.Required(),
		).
		MustRegister()

	ps.New(string(domain.ACMEHttp01ProviderTypeS3), ps.CategoryApply).
		Field("region", ps.ValueTypeText,
			ps.LabelKey("workflow_node.apply.form.s3_region.label"),
			ps.PlaceholderKey("workflow_node.apply.form.s3_region.placeholder"),
			ps.Required(),
		).
		Field("bucket", ps.ValueTypeText,
			ps.LabelKey("workflow_node.apply.form.s3_bucket.label"),
			ps.PlaceholderKey("workflow_node.apply.form.s3_bucket.placeholder"),
			ps.Required(),
		).
		MustRegister()

	ps.New(string(domain.ACMEHttp01ProviderTypeSSH), ps.CategoryApply).
		Field("webRootPath", ps.ValueTypeText,
			ps.LabelKey("workflow_node.apply.form.ssh_webroot_path.label"),
			ps.PlaceholderKey("workflow_node.apply.form.ssh_webroot_path.placeholder"),
			ps.TooltipKey("workflow_node.apply.form.ssh_webroot_path.tooltip"),
			ps.TooltipHtml(),
			ps.Default("/var/www/html/"),
			ps.Validate(ps.ValidatorRegex, ps.WithParam("pattern", "[/\\\\]$")),
			ps.Required(),
		).
		Field("useSCP", ps.ValueTypeSwitch,
			ps.LabelKey("workflow_node.apply.form.ssh_use_scp.label"),
			ps.TooltipKey("workflow_node.apply.form.ssh_use_scp.tooltip"),
			ps.TooltipHtml(),
		).
		MustRegister()

	ps.New(string(domain.ACMEDns01ProviderTypeTencentCloudDNS), ps.CategoryApply).
		MustRegister()

	ps.New(string(domain.ACMEDns01ProviderTypeTencentCloudEO), ps.CategoryApply).
		MustRegister()
}
