package deployers

import (
	"strings"

	"github.com/certimate-go/certimate/internal/domain"
	ps "github.com/certimate-go/certimate/internal/providerschema"
)

func init() {
	registerAliyunSchemas()
	registerAWSSchemas()
	registerAzureSchema()
	registerFTPSchema()
	registerLocalSchema()
	registerS3Schema()
	registerSSHSchema()
	registerTencentCloudSchemas()
	registerWebhookSchema()
}

func registerAliyunSchemas() {
	aliyunLoadBalancer(domain.DeploymentProviderTypeAliyunALB, "aliyun_alb").
		Field("domain", ps.ValueTypeText,
			inputWithHelp("aliyun_alb_snidomain"),
			ps.AllowClear(),
			ps.VisibleWhen("deployTarget").In("loadbalancer", "listener"),
			wildcardDomain(),
		).
		Field("autoPrune", ps.ValueTypeSwitch,
			label("aliyun_alb_auto_prune"),
			ps.Default(true),
			ps.VisibleWhen("deployTarget").In("loadbalancer", "listener"),
		).
		MustRegister()

	deploymentWithRegion(domain.DeploymentProviderTypeAliyunAPIGW, "aliyun_apigw").
		Field("serviceType", ps.ValueTypeSelect,
			selectInput("aliyun_apigw_service_type", "cloudnative", "traditional"),
			ps.Required(),
		).
		Field("gatewayId", ps.ValueTypeText,
			inputWithTooltip("aliyun_apigw_gateway_id"),
			ps.VisibleWhen("serviceType").Equals("cloudnative"),
			ps.Required(),
		).
		Field("groupId", ps.ValueTypeText,
			inputWithTooltip("aliyun_apigw_group_id"),
			ps.VisibleWhen("serviceType").Equals("traditional"),
			ps.Required(),
		).
		Field("domainMatchPattern", ps.ValueTypeRadio, domainMatchWithWildcardHint()).
		Field("domain", ps.ValueTypeText, matchedDomain("aliyun_apigw_domain")).
		MustRegister()

	deploymentWithRegion(domain.DeploymentProviderTypeAliyunCAS, "aliyun_cas").MustRegister()

	deploymentWithRegion(domain.DeploymentProviderTypeAliyunCASDeploy, "aliyun_casdeploy").
		Notice(formKey+"aliyun_casdeploy.guide").
		Field("resourceIds", ps.ValueTypeMultipleSplit,
			resourceList("aliyun_casdeploy_resource_ids"),
			ps.Validate(ps.ValidatorRegex, ps.WithParam("pattern", "^[1-9][0-9]*(;[1-9][0-9]*)*$")),
			ps.Required(),
		).
		Field("contactIds", ps.ValueTypeMultipleSplit,
			resourceList("aliyun_casdeploy_contact_ids"),
			ps.Validate(ps.ValidatorRegex, ps.WithParam("pattern", "^[1-9][0-9]*(;[1-9][0-9]*)*$")),
		).
		MustRegister()

	deployment(domain.DeploymentProviderTypeAliyunCDN).
		Field("region", ps.ValueTypeAutocomplete,
			inputWithTooltip("aliyun_cdn_region"),
			ps.Options("cn-hangzhou", "ap-southeast-1"),
			ps.WithFilterMode(ps.FilterModePrefix),
		).
		Field("domainMatchPattern", ps.ValueTypeRadio, domainMatchModes("exact", "wildcard", "certsan")).
		Field("domain", ps.ValueTypeText,
			input("aliyun_cdn_domain"),
			ps.VisibleWhen("domainMatchPattern").NotIn("certsan"),
			ps.RequiredWhen("domainMatchPattern").In("exact", "wildcard"),
			ps.ValidateWhen("domainMatchPattern").In("exact", "wildcard").Validator(ps.ValidatorDomain, ps.WithParam("allowWildcard", true)),
		).
		MustRegister()

	deploymentWithRegion(domain.DeploymentProviderTypeAliyunCLB, "aliyun_clb").
		Field("deployTarget", ps.ValueTypeSelect, deployTarget("aliyun_clb_deploy_target", "loadbalancer", "listener")).
		Field("loadbalancerId", ps.ValueTypeText, inputWithTooltip("aliyun_clb_loadbalancer_id"), ps.Required()).
		Field("listenerPort", ps.ValueTypeNumber,
			inputWithTooltip("aliyun_clb_listener_port"),
			ps.VisibleWhen("deployTarget").Equals("listener"),
			httpsPort(),
		).
		Field("domain", ps.ValueTypeText,
			inputWithHelp("aliyun_clb_snidomain"),
			ps.AllowClear(),
			ps.VisibleWhen("deployTarget").In("loadbalancer", "listener"),
			wildcardDomain(),
		).
		MustRegister()

	deployment(domain.DeploymentProviderTypeAliyunDCDN).
		Field("region", ps.ValueTypeAutocomplete,
			inputWithTooltip("aliyun_dcdn_region"),
			ps.AllowClear(),
			ps.Options("cn-hangzhou", "ap-southeast-1"),
		).
		Field("domainMatchPattern", ps.ValueTypeRadio, domainMatchWithWildcardHint()).
		Field("domain", ps.ValueTypeText, matchedDomain("aliyun_dcdn_domain")).
		MustRegister()

	deploymentWithRegion(domain.DeploymentProviderTypeAliyunDDoSPro, "aliyun_ddospro").
		Field("domainMatchPattern", ps.ValueTypeRadio, domainMatchWithWildcardHint()).
		Field("domain", ps.ValueTypeText, matchedDomain("aliyun_ddospro_domain")).
		MustRegister()

	deploymentWithRegion(domain.DeploymentProviderTypeAliyunESA, "aliyun_esa").
		Field("siteId", ps.ValueTypeText,
			inputWithTooltip("aliyun_esa_site_id"),
			ps.InputType("number"),
			ps.NumericValue("positiveInteger"),
			ps.Required(),
		).
		Field("autoPrune", ps.ValueTypeSwitch, label("aliyun_esa_auto_prune"), ps.Default(true)).
		MustRegister()

	deploymentWithRegion(domain.DeploymentProviderTypeAliyunESASaaS, "aliyun_esa_saas").
		Field("siteId", ps.ValueTypeText,
			inputWithTooltip("aliyun_esa_saas_site_id"),
			ps.InputType("number"),
			ps.NumericValue("positiveInteger"),
			ps.Required(),
		).
		Field("domainMatchPattern", ps.ValueTypeRadio, domainMatchModes("exact", "wildcard", "certsan")).
		Field("domain", ps.ValueTypeText, matchedDomain("aliyun_esa_saas_domain")).
		MustRegister()

	deploymentWithRegion(domain.DeploymentProviderTypeAliyunFC, "aliyun_fc").
		Field("serviceVersion", ps.ValueTypeSelect,
			input("aliyun_fc_service_version"),
			ps.Options("2.0", "3.0"),
			ps.Default("3.0"),
			ps.Required(),
		).
		Field("domainMatchPattern", ps.ValueTypeRadio, domainMatchWithWildcardHint()).
		Field("domain", ps.ValueTypeText, matchedDomain("aliyun_fc_domain")).
		MustRegister()

	deployment(domain.DeploymentProviderTypeAliyunGA).
		Field("deployTarget", ps.ValueTypeSelect, deployTarget("aliyun_ga_deploy_target", "accelerator", "listener")).
		Field("acceleratorId", ps.ValueTypeText, inputWithTooltip("aliyun_ga_accelerator_id"), ps.Required()).
		Field("listenerId", ps.ValueTypeText, listenerID("aliyun_ga_listener_id")).
		Field("domain", ps.ValueTypeText,
			inputWithHelp("aliyun_ga_snidomain"),
			ps.AllowClear(),
			ps.VisibleWhen("deployTarget").In("accelerator", "listener"),
			ps.Validate(ps.ValidatorDomain),
		).
		MustRegister()

	deploymentWithRegion(domain.DeploymentProviderTypeAliyunLive, "aliyun_live").
		Field("domainMatchPattern", ps.ValueTypeRadio, domainMatchWithWildcardHint()).
		Field("domain", ps.ValueTypeText, matchedDomain("aliyun_live_domain")).
		MustRegister()

	deploymentWithRegion(domain.DeploymentProviderTypeAliyunMSE, "aliyun_mse").
		Field("serviceType", ps.ValueTypeSelect,
			selectInput("aliyun_mse_service_type", "cloudnative"),
			ps.Default("cloudnative"),
			ps.Required(),
		).
		Field("gatewayId", ps.ValueTypeText,
			inputWithTooltip("aliyun_mse_gateway_id"),
			ps.VisibleWhen("serviceType").Equals("cloudnative"),
			ps.Required(),
		).
		Field("domainMatchPattern", ps.ValueTypeRadio, domainMatchWithWildcardHint(), ps.VisibleWhen("serviceType").Equals("cloudnative")).
		Field("domain", ps.ValueTypeText, ps.VisibleWhen("serviceType").Equals("cloudnative"), matchedDomain("aliyun_mse_domain")).
		MustRegister()

	aliyunLoadBalancer(domain.DeploymentProviderTypeAliyunNLB, "aliyun_nlb").MustRegister()

	deploymentWithRegion(domain.DeploymentProviderTypeAliyunOSS, "aliyun_oss").
		Field("bucket", ps.ValueTypeText, input("aliyun_oss_bucket"), ps.Required()).
		Field("domain", ps.ValueTypeText, input("aliyun_oss_domain"), wildcardDomain(), ps.Required()).
		MustRegister()

	deploymentWithRegion(domain.DeploymentProviderTypeAliyunVOD, "aliyun_vod").
		Field("domainMatchPattern", ps.ValueTypeRadio, domainMatchWithWildcardHint()).
		Field("domain", ps.ValueTypeText, matchedDomain("aliyun_vod_domain")).
		MustRegister()

	deploymentWithRegion(domain.DeploymentProviderTypeAliyunWAF, "aliyun_waf").
		Field("serviceVersion", ps.ValueTypeSelect,
			input("aliyun_waf_service_version"),
			ps.Options("3.0"),
			ps.Default("3.0"),
			ps.Required(),
		).
		Field("serviceType", ps.ValueTypeSelect,
			selectInput("aliyun_waf_service_type", "cloudresource", "cname"),
			ps.Required(),
		).
		Field("instanceId", ps.ValueTypeText, inputWithTooltip("aliyun_waf_instance_id"), ps.Required()).
		Field("resourceProduct", ps.ValueTypeAutocomplete,
			input("aliyun_waf_resource_product"),
			ps.Options("ecs", "clb4", "clb7", "nlb"),
			ps.VisibleWhen("serviceType").Equals("cloudresource"),
			ps.Required(),
		).
		Field("resourceId", ps.ValueTypeText,
			input("aliyun_waf_resource_id"),
			ps.VisibleWhen("serviceType").Equals("cloudresource"),
			ps.Required(),
		).
		Field("resourcePort", ps.ValueTypeNumber,
			input("aliyun_waf_resource_port"),
			ps.VisibleWhen("serviceType").Equals("cloudresource"),
			httpsPort(),
		).
		Field("domain", ps.ValueTypeText, inputWithHelp("aliyun_waf_domain"), ps.AllowClear(), wildcardDomain()).
		MustRegister()
}

func aliyunLoadBalancer(provider domain.DeploymentProviderType, key string) *ps.Builder {
	return deploymentWithRegion(provider, key).
		Field("deployTarget", ps.ValueTypeSelect, deployTarget(key+"_deploy_target", "loadbalancer", "listener")).
		Field("loadbalancerId", ps.ValueTypeText,
			inputWithTooltip(key+"_loadbalancer_id"),
			ps.VisibleWhen("deployTarget").Equals("loadbalancer"),
			ps.Required(),
		).
		Field("listenerId", ps.ValueTypeText, listenerID(key+"_listener_id"))
}

func registerAWSSchemas() {
	deploymentWithRegion(domain.DeploymentProviderTypeAWSACM, "aws_acm").
		Field("certificateArn", ps.ValueTypeText, inputWithHelp("aws_acm_certificate_arn"), ps.AllowClear()).
		MustRegister()

	awsLoadBalancer(domain.DeploymentProviderTypeAWSALB, "aws_alb").MustRegister()

	deploymentWithRegion(domain.DeploymentProviderTypeAWSAPIGateway, "aws_apigateway").
		Field("domain", ps.ValueTypeText, input("aws_apigateway_domain"), wildcardDomain(), ps.Required()).
		Field("certificateSource", ps.ValueTypeSelect, certificateSource("aws_apigateway_certificate_source", "ACM")).
		MustRegister()

	deploymentWithRegion(domain.DeploymentProviderTypeAWSAmplify, "aws_amplify").
		Field("appId", ps.ValueTypeText, inputWithTooltip("aws_amplify_app_id"), ps.Required()).
		Field("domain", ps.ValueTypeText, input("aws_amplify_domain"), ps.Validate(ps.ValidatorDomain), ps.Required()).
		Field("certificateSource", ps.ValueTypeSelect, certificateSource("aws_amplify_certificate_source", "ACM")).
		MustRegister()

	deploymentWithRegion(domain.DeploymentProviderTypeAWSCLB, "aws_clb").
		Field("loadbalancerName", ps.ValueTypeText, inputWithTooltip("aws_clb_loadbalancer_name"), ps.Required()).
		Field("loadbalancerPort", ps.ValueTypeNumber, inputWithTooltip("aws_clb_loadbalancer_port"), httpsPort()).
		Field("certificateSource", ps.ValueTypeSelect, certificateSource("aws_clb_certificate_source", "ACM", "IAM")).
		MustRegister()

	deploymentWithRegion(domain.DeploymentProviderTypeAWSCloudFront, "aws_cloudfront").
		Field("distributionId", ps.ValueTypeText, inputWithTooltip("aws_cloudfront_distribution_id"), ps.Required()).
		Field("certificateSource", ps.ValueTypeSelect, certificateSource("aws_cloudfront_certificate_source", "ACM", "IAM")).
		MustRegister()

	deploymentWithRegion(domain.DeploymentProviderTypeAWSIAM, "aws_iam").
		Field("certificatePath", ps.ValueTypeText,
			inputWithTooltip("aws_iam_certificate_path"),
			ps.AllowClear(),
			ps.Default("/"),
			ps.Validate(ps.ValidatorRegex, ps.WithParam("pattern", "^/(.*/)?$")),
		).
		MustRegister()

	awsLoadBalancer(domain.DeploymentProviderTypeAWSNLB, "aws_nlb").MustRegister()
}

func awsLoadBalancer(provider domain.DeploymentProviderType, key string) *ps.Builder {
	return deploymentWithRegion(provider, key).
		Field("loadbalancerArn", ps.ValueTypeText, inputWithTooltip(key+"_loadbalancer_arn"), ps.Required()).
		Field("listenerArn", ps.ValueTypeText, inputWithTooltip(key+"_listener_arn"), ps.Required()).
		Field("certificateSource", ps.ValueTypeSelect, certificateSource(key+"_certificate_source", "ACM", "IAM")).
		Field("isDefault", ps.ValueTypeSwitch, label(key+"_is_default"), ps.Default(true)).
		Field("autoPrune", ps.ValueTypeSwitch, label(key+"_auto_prune"), ps.Default(true))
}

func registerAzureSchema() {
	deployment(domain.DeploymentProviderTypeAzureKeyVault).
		Field("keyvaultName", ps.ValueTypeText, inputWithTooltip("azure_keyvault_name"), ps.Required()).
		Field("certificateName", ps.ValueTypeText,
			inputWithHelp("azure_keyvault_certificate_name"),
			ps.Validate(ps.ValidatorRegex, ps.WithParam("pattern", "^[a-zA-Z0-9-]{1,127}$")),
		).
		MustRegister()
}

func registerFTPSchema() {
	filePaths(deployment(domain.DeploymentProviderTypeFTP), "/certimate").MustRegister()
}

func registerLocalSchema() {
	local := deployment(domain.DeploymentProviderTypeLocal).
		Notice(formKey + "local.guide")
	filePaths(local, "/etc/ssl/certimate").
		Field("shellEnv", ps.ValueTypeSelect,
			label("local_shell_env"),
			labeledOptions("local_shell_env", "sh", "cmd", "powershell"),
			ps.Default("sh"),
			ps.Required(),
		).
		Field("preCommand", ps.ValueTypeCode,
			input("local_pre_command"),
			ps.Target("shellEnv"),
			scriptEditor("local", "sh_backup_files", "ps_backup_files"),
		).
		Field("postCommand", ps.ValueTypeCode,
			input("local_post_command"),
			ps.Target("shellEnv"),
			scriptEditor("local", "sh_reload_nginx", "ps_binding_iis", "ps_binding_netsh", "ps_binding_rdp"),
		).
		MustRegister()
}

func registerS3Schema() {
	s3 := deployment(domain.DeploymentProviderTypeS3).
		Field("region", ps.ValueTypeText, input("s3_region"), ps.Required()).
		Field("bucket", ps.ValueTypeText, input("s3_bucket"), ps.Required())
	s3 = certificateFormat(s3, "objectKeyForCrt").
		Field("objectKeyForKey", ps.ValueTypeText,
			input("s3_object_key_for_key"),
			ps.Default(".certimate/cert.key"),
			ps.VisibleWhen("fileFormat").Equals("PEM"),
			ps.MaxLength(256),
		).
		Field("objectKeyForCrt", ps.ValueTypeText,
			input("s3_object_key_for_crt"),
			ps.Default(".certimate/cert.crt"),
			ps.MaxLength(256),
		).
		Field("objectKeyForCrtOnlyServer", ps.ValueTypeText,
			inputWithHelp("s3_object_key_for_servercrt"),
			ps.AllowClear(),
			ps.VisibleWhen("fileFormat").Equals("PEM"),
			ps.MaxLength(256),
		).
		Field("objectKeyForCrtOnlyIntermedia", ps.ValueTypeText,
			inputWithHelp("s3_object_key_for_intermediacrt"),
			ps.AllowClear(),
			ps.VisibleWhen("fileFormat").Equals("PEM"),
			ps.MaxLength(256),
		)
	keyStore(s3).MustRegister()
}

func registerSSHSchema() {
	ssh := deployment(domain.DeploymentProviderTypeSSH).
		Field("useSCP", ps.ValueTypeSwitch, label("ssh_use_scp"), tooltip("ssh_use_scp"))
	filePaths(ssh, "/etc/ssl/certimate").
		Field("preCommand", ps.ValueTypeCode,
			input("ssh_pre_command"),
			scriptEditor("ssh", "sh_backup_files", "ps_backup_files"),
		).
		Field("postCommand", ps.ValueTypeCode,
			input("ssh_post_command"),
			scriptEditor("ssh",
				"sh_reload_nginx", "sh_replace_synologydsm_ssl", "sh_replace_fnos_ssl", "sh_replace_qnap_ssl",
				"ps_binding_iis", "ps_binding_netsh", "ps_binding_rdp",
			),
		).
		Field("useREPL", ps.ValueTypeSwitch, label("ssh_use_repl"), tooltip("ssh_use_repl")).
		MustRegister()
}

func registerTencentCloudSchemas() {
	deploymentWithEndpoint(domain.DeploymentProviderTypeTencentCloudCDN, "tencentcloud_cdn").
		Field("domainMatchPattern", ps.ValueTypeRadio, domainMatchWithWildcardHint()).
		Field("domain", ps.ValueTypeText, matchedDomain("tencentcloud_cdn_domain")).
		MustRegister()

	deploymentWithEndpoint(domain.DeploymentProviderTypeTencentCloudCLB, "tencentcloud_clb").
		Field("region", ps.ValueTypeText, inputWithTooltip("tencentcloud_clb_region"), ps.Required()).
		Field("deployTarget", ps.ValueTypeSelect,
			deployTarget("tencentcloud_clb_deploy_target", "loadbalancer", "listener", "ruledomain"),
		).
		Field("loadbalancerId", ps.ValueTypeText, inputWithTooltip("tencentcloud_clb_loadbalancer_id"), ps.Required()).
		Field("listenerId", ps.ValueTypeText,
			inputWithTooltip("tencentcloud_clb_listener_id"),
			ps.VisibleWhen("deployTarget").In("listener", "ruledomain"),
			ps.Required(),
		).
		Field("domain", ps.ValueTypeText,
			input("tencentcloud_clb_ruledomain"),
			ps.VisibleWhen("deployTarget").Equals("ruledomain"),
			wildcardDomain(),
			ps.Required(),
		).
		MustRegister()

	deploymentWithRegion(domain.DeploymentProviderTypeTencentCloudCOS, "tencentcloud_cos").
		Field("bucket", ps.ValueTypeText, input("tencentcloud_cos_bucket"), ps.Required()).
		Field("domain", ps.ValueTypeText, input("tencentcloud_cos_domain"), ps.Validate(ps.ValidatorDomain), ps.Required()).
		MustRegister()

	deploymentWithEndpoint(domain.DeploymentProviderTypeTencentCloudCSS, "tencentcloud_css").
		Field("domainMatchPattern", ps.ValueTypeRadio, domainMatchModes("exact", "certsan")).
		Field("domain", ps.ValueTypeText, matchedDomain("tencentcloud_css_domain")).
		MustRegister()

	deploymentWithEndpoint(domain.DeploymentProviderTypeTencentCloudDDoSPro, "tencentcloud_ddospro").
		Field("instanceId", ps.ValueTypeText, inputWithTooltip("tencentcloud_ddospro_instance_id"), ps.Required()).
		Field("domainMatchPattern", ps.ValueTypeRadio, domainMatchWithWildcardHint()).
		Field("domain", ps.ValueTypeText, matchedDomain("tencentcloud_ddospro_domain")).
		MustRegister()

	deploymentWithEndpoint(domain.DeploymentProviderTypeTencentCloudECDN, "tencentcloud_ecdn").
		Field("domainMatchPattern", ps.ValueTypeRadio, domainMatchWithWildcardHint()).
		Field("domain", ps.ValueTypeText, matchedDomain("tencentcloud_ecdn_domain")).
		MustRegister()

	deploymentWithEndpoint(domain.DeploymentProviderTypeTencentCloudEO, "tencentcloud_eo").
		Field("zoneId", ps.ValueTypeText, inputWithTooltip("tencentcloud_eo_zone_id"), ps.Required()).
		Field("domainMatchPattern", ps.ValueTypeRadio, domainMatchWithWildcardHint()).
		Field("domains", ps.ValueTypeMultipleSplit,
			domainList("tencentcloud_eo_domains"),
			ps.VisibleWhen("domainMatchPattern").Not("certsan"),
		).
		Field("enableMultipleSSL", ps.ValueTypeSwitch,
			label("tencentcloud_eo_enable_multiple_ssl"),
			ps.ExtraKey(formKey+"tencentcloud_eo_enable_multiple_ssl.help"),
		).
		MustRegister()

	deploymentWithEndpoint(domain.DeploymentProviderTypeTencentCloudEOMakers, "tencentcloud_eomakers").
		Field("apiToken", ps.ValueTypeSecret, inputWithTooltip("tencentcloud_eomakers_api_token"), ps.Secret(), ps.Required()).
		Field("projectId", ps.ValueTypeText, inputWithTooltip("tencentcloud_eomakers_project_id"), ps.Required()).
		Field("domainMatchPattern", ps.ValueTypeRadio, domainMatchWithWildcardHint()).
		Field("domains", ps.ValueTypeMultipleSplit,
			domainList("tencentcloud_eomakers_domains"),
			ps.VisibleWhen("domainMatchPattern").Not("certsan"),
		).
		Field("enableMultipleSSL", ps.ValueTypeSwitch,
			label("tencentcloud_eomakers_enable_multiple_ssl"),
			ps.ExtraKey(formKey+"tencentcloud_eomakers_enable_multiple_ssl.help"),
		).
		MustRegister()

	deploymentWithEndpoint(domain.DeploymentProviderTypeTencentCloudGA2, "tencentcloud_ga2").
		Field("deployTarget", ps.ValueTypeSelect, deployTarget("tencentcloud_ga2_deploy_target", "listener")).
		Field("acceleratorId", ps.ValueTypeText, inputWithTooltip("tencentcloud_ga2_accelerator_id"), ps.Required()).
		Field("listenerId", ps.ValueTypeText, listenerID("tencentcloud_ga2_listener_id")).
		Field("autoPrune", ps.ValueTypeSwitch,
			label("tencentcloud_ga2_auto_prune"),
			ps.Default(false),
			ps.VisibleWhen("deployTarget").Equals("listener"),
		).
		MustRegister()

	deploymentWithEndpoint(domain.DeploymentProviderTypeTencentCloudGAAP, "tencentcloud_gaap").
		Field("deployTarget", ps.ValueTypeSelect, deployTarget("tencentcloud_gaap_deploy_target", "listener")).
		Field("proxyId", ps.ValueTypeText, inputWithTooltip("tencentcloud_gaap_proxy_id")).
		Field("listenerId", ps.ValueTypeText, listenerID("tencentcloud_gaap_listener_id")).
		MustRegister()

	deploymentWithEndpoint(domain.DeploymentProviderTypeTencentCloudSCF, "tencentcloud_scf").
		Field("region", ps.ValueTypeText, inputWithTooltip("tencentcloud_scf_region"), ps.Required()).
		Field("domainMatchPattern", ps.ValueTypeRadio, domainMatchModes("exact", "certsan")).
		Field("domain", ps.ValueTypeText, matchedDomain("tencentcloud_scf_domain")).
		MustRegister()

	deploymentWithEndpoint(domain.DeploymentProviderTypeTencentCloudSSL, "tencentcloud_ssl").MustRegister()

	deploymentWithEndpoint(domain.DeploymentProviderTypeTencentCloudSSLDeploy, "tencentcloud_ssldeploy").
		Notice(formKey+"tencentcloud_ssldeploy.guide").
		Field("resourceRegion", ps.ValueTypeText, inputWithTooltip("tencentcloud_ssldeploy_resource_region")).
		Field("resourceProduct", ps.ValueTypeAutocomplete,
			inputWithTooltip("tencentcloud_ssldeploy_resource_product"),
			ps.Options("apigateway", "cdn", "clb", "cos", "ddos", "lighthouse", "live", "tcb", "teo", "tke", "tse", "vod", "waf"),
			ps.Required(),
		).
		Field("resourceIds", ps.ValueTypeMultipleSplit,
			resourceList("tencentcloud_ssldeploy_resource_ids"),
			ps.Validate(ps.ValidatorRegex, ps.WithParam("pattern", "^[A-Za-z0-9*._|\\-]+(;[A-Za-z0-9*._|\\-]+)*$")),
			ps.Required(),
		).
		MustRegister()

	deploymentWithEndpoint(domain.DeploymentProviderTypeTencentCloudSSLUpdate, "tencentcloud_sslupdate").
		Notice(formKey+"tencentcloud_sslupdate.guide").
		Field("certificateId", ps.ValueTypeText, inputWithTooltip("tencentcloud_sslupdate_certificate_id"), ps.Required()).
		Field("resourceRegions", ps.ValueTypeMultipleSplit, resourceList("tencentcloud_sslupdate_resource_regions")).
		Field("resourceProducts", ps.ValueTypeMultipleSplit,
			resourceList("tencentcloud_sslupdate_resource_products"),
			ps.Required(),
		).
		Field("isReplaced", ps.ValueTypeSwitch,
			label("tencentcloud_sslupdate_is_replaced"),
			tooltip("tencentcloud_sslupdate_is_replaced"),
		).
		MustRegister()

	deploymentWithEndpoint(domain.DeploymentProviderTypeTencentCloudTSE, "tencentcloud_tse").
		Field("region", ps.ValueTypeText, input("tencentcloud_tse_region"), ps.Required()).
		Field("serviceType", ps.ValueTypeSelect,
			selectInput("tencentcloud_tse_service_type", "cloudnative"),
			ps.Default("cloudnative"),
			ps.Required(),
		).
		Field("gatewayId", ps.ValueTypeText,
			inputWithTooltip("tencentcloud_tse_gateway_id"),
			ps.VisibleWhen("serviceType").Equals("cloudnative"),
			ps.Required(),
		).
		Field("domains", ps.ValueTypeMultipleSplit,
			domainList("tencentcloud_tse_domains"),
			ps.VisibleWhen("serviceType").Equals("cloudnative"),
		).
		Field("certificateId", ps.ValueTypeText,
			inputWithTooltip("tencentcloud_tse_certificate_id"),
			ps.ExtraKey(formKey+"tencentcloud_tse_certificate_id.help"),
			ps.VisibleWhen("serviceType").Equals("cloudnative"),
		).
		MustRegister()

	deploymentWithEndpoint(domain.DeploymentProviderTypeTencentCloudVOD, "tencentcloud_vod").
		Field("subAppId", ps.ValueTypeText,
			inputWithTooltip("tencentcloud_vod_sub_app_id"),
			ps.InputType("number"),
			ps.NumericValue("positiveInteger"),
		).
		Field("domainMatchPattern", ps.ValueTypeRadio, domainMatchModes("exact", "certsan")).
		Field("domain", ps.ValueTypeText, matchedDomain("tencentcloud_vod_domain")).
		MustRegister()

	deploymentWithEndpoint(domain.DeploymentProviderTypeTencentCloudWAF, "tencentcloud_waf").
		Field("region", ps.ValueTypeText, inputWithTooltip("tencentcloud_waf_region"), ps.Required()).
		Field("instanceId", ps.ValueTypeText, inputWithTooltip("tencentcloud_waf_instance_id"), ps.Required()).
		Field("domain", ps.ValueTypeText, input("tencentcloud_waf_domain"), ps.Validate(ps.ValidatorDomain), ps.Required()).
		Field("domainId", ps.ValueTypeText, inputWithTooltip("tencentcloud_waf_domain_id"), ps.Required()).
		MustRegister()
}

func registerWebhookSchema() {
	deployment(domain.DeploymentProviderTypeWebhook).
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
			inputWithHelp("webhook_data"),
			ps.Validate(ps.ValidatorJsonObject),
			ps.Language("json"),
			ps.Widget("jsonBody"),
		).
		Field("timeout", ps.ValueTypeText,
			input("webhook_timeout"),
			ps.NumericValue("positiveInteger"),
			ps.UnitKey(formKey+"webhook_timeout.unit"),
			ps.AllowClear(),
			ps.InputType("number"),
			ps.Validate(ps.ValidatorPositiveInteger),
		).
		MustRegister()
}

const formKey = "workflow_node.deploy.form."

func deployment(provider domain.DeploymentProviderType) *ps.Builder {
	return ps.New(string(provider), ps.CategoryDeploy)
}

func deploymentWithRegion(provider domain.DeploymentProviderType, key string) *ps.Builder {
	return deployment(provider).Field("region", ps.ValueTypeText, inputWithTooltip(key+"_region"), ps.Required())
}

func deploymentWithEndpoint(provider domain.DeploymentProviderType, key string) *ps.Builder {
	return deployment(provider).Field("endpoint", ps.ValueTypeText, inputWithTooltip(key+"_endpoint"), ps.AllowClear())
}

func combine(opts ...ps.FieldOption) ps.FieldOption {
	return func(f *ps.Field) {
		for _, opt := range opts {
			opt(f)
		}
	}
}

func label(key string) ps.FieldOption {
	return ps.LabelKey(formKey + key + ".label")
}

func input(key string) ps.FieldOption {
	return combine(label(key), ps.PlaceholderKey(formKey+key+".placeholder"))
}

func tooltip(key string) ps.FieldOption {
	return combine(ps.TooltipKey(formKey+key+".tooltip"), ps.TooltipHtml())
}

func inputWithTooltip(key string) ps.FieldOption {
	return combine(input(key), tooltip(key))
}

func inputWithHelp(key string) ps.FieldOption {
	return combine(input(key), ps.ExtraKey(formKey+key+".help"))
}

func multipleInput(key string) ps.FieldOption {
	modal := formKey + key + ".multiple_input_modal."
	return combine(inputWithHelp(key), ps.Multiple(";", modal+"title", modal+"placeholder"))
}

func resourceList(key string) ps.FieldOption {
	return combine(multipleInput(key), tooltip(key))
}

func domainList(key string) ps.FieldOption {
	return combine(
		multipleInput(key),
		ps.Validate(ps.ValidatorDomain, ps.WithParam("allowWildcard", true), ps.WithParam("separator", ";")),
		ps.Required(),
	)
}

func labeledOptions(key string, values ...string) ps.FieldOption {
	options := make([]ps.Option, len(values))
	for i, value := range values {
		options[i] = ps.Option{Value: value, LabelKey: formKey + key + ".option." + strings.ToLower(value) + ".label"}
	}
	return ps.OptionsWith(options...)
}

func selectInput(key string, values ...string) ps.FieldOption {
	return combine(input(key), labeledOptions(key, values...))
}

func deployTarget(key string, targets ...string) ps.FieldOption {
	return combine(input("shared_deploy_target"), labeledOptions(key, targets...), ps.Default("listener"), ps.Required())
}

func listenerID(key string) ps.FieldOption {
	return combine(inputWithTooltip(key), ps.VisibleWhen("deployTarget").Equals("listener"), ps.Required())
}

func certificateSource(key string, sources ...string) ps.FieldOption {
	return combine(input(key), ps.Options(sources...), ps.Default("ACM"), ps.Required())
}

func httpsPort() ps.FieldOption {
	return combine(ps.InputType("number"), ps.Default(443), ps.Min(1), ps.Max(65535), ps.Validate(ps.ValidatorPort), ps.Required())
}

func domainMatchModes(modes ...string) ps.FieldOption {
	const key = "shared_domain_match_pattern"
	return combine(label(key), labeledOptions(key, modes...), ps.DefaultOnMissing("exact"), ps.Required())
}

func domainMatchWithWildcardHint() ps.FieldOption {
	return combine(
		domainMatchModes("exact", "wildcard", "certsan"),
		ps.ExtraKey(formKey+"shared_domain_match_pattern.option.exact.help.wildcard"),
		ps.ExtraHtml(),
		ps.ExtraWhen("domainMatchPattern", "exact"),
	)
}

func wildcardDomain() ps.FieldOption {
	return ps.Validate(ps.ValidatorDomain, ps.WithParam("allowWildcard", true))
}

func matchedDomain(key string) ps.FieldOption {
	return combine(input(key), ps.VisibleWhen("domainMatchPattern").Not("certsan"), wildcardDomain(), ps.Required())
}

func certificateFormat(b *ps.Builder, target string) *ps.Builder {
	return b.Field("fileFormat", ps.ValueTypeSelect,
		selectInput("shared_file_format", "PEM", "PFX", "JKS"),
		ps.DefaultOnMissing("PEM"),
		ps.Widget("certificateFormat"),
		ps.Target(target),
		ps.Required(),
	)
}

func filePaths(b *ps.Builder, dir string) *ps.Builder {
	b = certificateFormat(b, "filePathForCrt").
		Field("filePathForKey", ps.ValueTypeText,
			inputWithHelp("shared_file_path_for_key"),
			ps.Default(dir+"/cert.key"),
			ps.VisibleWhen("fileFormat").Equals("PEM"),
			ps.MaxLength(256),
		).
		Field("filePathForCrt", ps.ValueTypeText,
			inputWithHelp("shared_file_path_for_crt"),
			ps.Default(dir+"/cert.crt"),
			ps.MaxLength(256),
		).
		Field("filePathForCrtOnlyServer", ps.ValueTypeText,
			inputWithHelp("shared_file_path_for_servercrt"),
			ps.AllowClear(),
			ps.VisibleWhen("fileFormat").Equals("PEM"),
			ps.MaxLength(256),
		).
		Field("filePathForCrtOnlyIntermedia", ps.ValueTypeText,
			inputWithHelp("shared_file_path_for_intermediacrt"),
			ps.AllowClear(),
			ps.VisibleWhen("fileFormat").Equals("PEM"),
			ps.MaxLength(256),
		)
	return keyStore(b)
}

func keyStore(b *ps.Builder) *ps.Builder {
	return b.Field("pfxPassword", ps.ValueTypeSecret,
		input("shared_pfx_password"),
		ps.VisibleWhen("fileFormat").Equals("PFX"),
		ps.Widget("randomPassword"),
		ps.Secret(),
		ps.Required(),
	).
		Field("pfxEncoder", ps.ValueTypeSelect,
			selectInput("shared_pfx_encoder", "LegacyRC2", "LegacyDES", "Modern2023", "Modern2026"),
			ps.VisibleWhen("fileFormat").Equals("PFX"),
		).
		Field("jksAlias", ps.ValueTypeText,
			inputWithTooltip("shared_jks_alias"),
			ps.VisibleWhen("fileFormat").Equals("JKS"),
			ps.Widget("randomAlias"),
			ps.Required(),
		).
		Field("jksKeypass", ps.ValueTypeSecret,
			inputWithTooltip("shared_jks_keypass"),
			ps.VisibleWhen("fileFormat").Equals("JKS"),
			ps.Widget("randomPassword"),
			ps.Secret(),
			ps.Required(),
		).
		Field("jksStorepass", ps.ValueTypeSecret,
			inputWithTooltip("shared_jks_storepass"),
			ps.VisibleWhen("fileFormat").Equals("JKS"),
			ps.Widget("randomPassword"),
			ps.Secret(),
			ps.Required(),
		)
}

func scriptEditor(provider string, names ...string) ps.FieldOption {
	options := make([]ps.Option, len(names))
	for i, name := range names {
		options[i] = ps.Option{Value: name, LabelKey: formKey + provider + "_preset_scripts." + name}
	}
	return combine(ps.Widget("script"), ps.Language("shell"), ps.MaxLength(20480), ps.OptionsWith(options...))
}
