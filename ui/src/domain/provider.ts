import { withBasePath } from "@/utils/url";

export type ProviderSource = "core" | "plugin";

interface BaseProvider<P> {
  type: P;
  name: string;
  icon: string;
  builtin: boolean;
  source?: ProviderSource;
}

interface BaseProviderWithAccess<P> extends BaseProvider<P> {
  provider: AccessProviderType;
}

// #region AccessProvider
export const ACCESS_PROVIDERS = Object.freeze(
  /*
    注意：如果追加新的常量值，请保持以 ASCII 排序。
    NOTICE: If you add new constant, please keep ASCII order.
   */
  {
    ACMECA: "acmeca",
    ACTALISSSL: "actalisssl",
    ALIYUN: "aliyun",
    AWS: "aws",
    AZURE: "azure",
    CLOUDFLARE: "cloudflare",
    DIGICERT: "digicert",
    EMAIL: "email",
    FTP: "ftp",
    GLOBALSIGNATLAS: "globalsignatlas",
    GOOGLETRUSTSERVICES: "googletrustservices",
    LETSENCRYPT: "letsencrypt",
    LETSENCRYPTSTAGING: "letsencryptstaging",
    LITESSL: "litessl",
    LOCAL: "local",
    S3: "s3",
    SECTIGO: "sectigo",
    SSH: "ssh",
    SSLCOM: "sslcom",
    TENCENTCLOUD: "tencentcloud",
    WEBHOOK: "webhook",
    ZEROSSL: "zerossl",
  } as const
);

export type AccessProviderType = (typeof ACCESS_PROVIDERS)[keyof typeof ACCESS_PROVIDERS];

export const ACCESS_USAGES = Object.freeze({
  DNS: "dns",
  HOSTING: "hosting",
  CA: "ca",
  NOTIFICATION: "notification",
} as const);

export type AccessUsageType = (typeof ACCESS_USAGES)[keyof typeof ACCESS_USAGES];

export interface AccessProvider extends BaseProvider<string> {
  usages: AccessUsageType[];
}

export const accessProvidersMap: Map<string, AccessProvider> = new Map(
  /*
    注意：此处的顺序决定显示在前端的顺序。
    NOTICE: The following order determines the order displayed at the frontend.
  */
  (
    [
      [ACCESS_PROVIDERS.LOCAL, "provider.local", "/imgs/providers/local.svg", [ACCESS_USAGES.HOSTING], "builtin"],
      [ACCESS_PROVIDERS.SSH, "provider.ssh", "/imgs/providers/ssh.svg", [ACCESS_USAGES.HOSTING]],
      [ACCESS_PROVIDERS.FTP, "provider.ftp", "/imgs/providers/ftp.svg", [ACCESS_USAGES.HOSTING]],
      [ACCESS_PROVIDERS.WEBHOOK, "provider.webhook", "/imgs/providers/webhook.svg", [ACCESS_USAGES.HOSTING, ACCESS_USAGES.NOTIFICATION]],
      [ACCESS_PROVIDERS.S3, "provider.s3", "/imgs/providers/s3.svg", [ACCESS_USAGES.HOSTING]],

      [ACCESS_PROVIDERS.ALIYUN, "provider.aliyun", "/imgs/providers/aliyun.svg", [ACCESS_USAGES.DNS, ACCESS_USAGES.HOSTING]],
      [ACCESS_PROVIDERS.TENCENTCLOUD, "provider.tencentcloud", "/imgs/providers/tencentcloud.svg", [ACCESS_USAGES.DNS, ACCESS_USAGES.HOSTING]],
      [ACCESS_PROVIDERS.AWS, "provider.aws", "/imgs/providers/aws.svg", [ACCESS_USAGES.DNS, ACCESS_USAGES.HOSTING]],
      [ACCESS_PROVIDERS.AZURE, "provider.azure", "/imgs/providers/azure.svg", [ACCESS_USAGES.DNS, ACCESS_USAGES.HOSTING]],
      [ACCESS_PROVIDERS.CLOUDFLARE, "provider.cloudflare", "/imgs/providers/cloudflare.svg", [ACCESS_USAGES.DNS, ACCESS_USAGES.HOSTING]],

      [ACCESS_PROVIDERS.LETSENCRYPT, "provider.letsencrypt", "/imgs/providers/letsencrypt.svg", [ACCESS_USAGES.CA], "builtin"],
      [ACCESS_PROVIDERS.LETSENCRYPTSTAGING, "provider.letsencryptstaging", "/imgs/providers/letsencrypt.svg", [ACCESS_USAGES.CA], "builtin"],
      [ACCESS_PROVIDERS.ACTALISSSL, "provider.actalisssl", "/imgs/providers/actalisssl.png", [ACCESS_USAGES.CA]],
      [ACCESS_PROVIDERS.DIGICERT, "provider.digicert", "/imgs/providers/digicert.svg", [ACCESS_USAGES.CA]],
      [ACCESS_PROVIDERS.GLOBALSIGNATLAS, "provider.globalsignatlas", "/imgs/providers/globalsignatlas.png", [ACCESS_USAGES.CA]],
      [ACCESS_PROVIDERS.GOOGLETRUSTSERVICES, "provider.googletrustservices", "/imgs/providers/google.svg", [ACCESS_USAGES.CA]],
      [ACCESS_PROVIDERS.LITESSL, "provider.litessl", "/imgs/providers/litessl.svg", [ACCESS_USAGES.CA]],
      [ACCESS_PROVIDERS.SECTIGO, "provider.sectigo", "/imgs/providers/sectigo.svg", [ACCESS_USAGES.CA]],
      [ACCESS_PROVIDERS.SSLCOM, "provider.sslcom", "/imgs/providers/sslcom.svg", [ACCESS_USAGES.CA]],
      [ACCESS_PROVIDERS.ZEROSSL, "provider.zerossl", "/imgs/providers/zerossl.svg", [ACCESS_USAGES.CA]],
      [ACCESS_PROVIDERS.ACMECA, "provider.acmeca", "/imgs/providers/acmeca.svg", [ACCESS_USAGES.CA]],

      [ACCESS_PROVIDERS.EMAIL, "provider.email", "/imgs/providers/email.svg", [ACCESS_USAGES.NOTIFICATION]],
    ] satisfies Array<[AccessProviderType, string, string, AccessUsageType[], "builtin"] | [AccessProviderType, string, string, AccessUsageType[]]>
  ).map(([type, name, icon, usages, builtin]) => [
    type,
    {
      type: type,
      name: name,
      icon: withBasePath(icon),
      usages: usages,
      builtin: builtin === "builtin",
    },
  ])
);
export const getAccessProvider = (type: string): AccessProvider | undefined => {
  const provider = accessProvidersMap.get(type);
  if (provider) return provider;

  const dnsProvider = getACMEDns01Provider(type);
  if (dnsProvider?.aliases?.includes(type)) return accessProvidersMap.get(dnsProvider.provider);
};

// #endregion

// #region CAProvider
export const CA_PROVIDERS = Object.freeze(
  /*
    注意：如果追加新的常量值，请保持以 ASCII 排序。
    NOTICE: If you add new constant, please keep ASCII order.
   */
  {
    ACMECA: `${ACCESS_PROVIDERS.ACMECA}`,
    ACTALISSSL: `${ACCESS_PROVIDERS.ACTALISSSL}`,
    DIGICERT: `${ACCESS_PROVIDERS.DIGICERT}`,
    GLOBALSIGNATLAS: `${ACCESS_PROVIDERS.GLOBALSIGNATLAS}`,
    GOOGLETRUSTSERVICES: `${ACCESS_PROVIDERS.GOOGLETRUSTSERVICES}`,
    LETSENCRYPT: `${ACCESS_PROVIDERS.LETSENCRYPT}`,
    LETSENCRYPTSTAGING: `${ACCESS_PROVIDERS.LETSENCRYPTSTAGING}`,
    LITESSL: `${ACCESS_PROVIDERS.LITESSL}`,
    SECTIGO: `${ACCESS_PROVIDERS.SECTIGO}`,
    SSLCOM: `${ACCESS_PROVIDERS.SSLCOM}`,
    ZEROSSL: `${ACCESS_PROVIDERS.ZEROSSL}`,
  } as const
);

export type CAProviderType = (typeof CA_PROVIDERS)[keyof typeof CA_PROVIDERS];

export interface CAProvider extends BaseProviderWithAccess<CAProviderType> {
  description?: string;
  accessOptional: boolean;
}

export const caProvidersMap: Map<CAProvider["type"] | string, CAProvider> = new Map(
  /*
    注意：此处的顺序决定显示在前端的顺序。
    NOTICE: The following order determines the order displayed at the frontend.
  */
  (
    [
      [CA_PROVIDERS.LETSENCRYPT, "letsencrypt.org", "builtin"],
      [CA_PROVIDERS.LETSENCRYPTSTAGING, "letsencrypt.org", "builtin"],
      [CA_PROVIDERS.ACTALISSSL, "actalis.com"],
      [CA_PROVIDERS.DIGICERT, "digicert.com"],
      [CA_PROVIDERS.GLOBALSIGNATLAS, "atlas.globalsign.com"],
      [CA_PROVIDERS.GOOGLETRUSTSERVICES, "pki.goog"],
      [CA_PROVIDERS.SECTIGO, "sectigo.com"],
      [CA_PROVIDERS.SSLCOM, "ssl.com"],
      [CA_PROVIDERS.ZEROSSL, "zerossl.com", undefined, "accessOptional"],
      [CA_PROVIDERS.LITESSL, "litessl.cn (freessl.cn)"],
      [CA_PROVIDERS.ACMECA, "ACME v2 (RFC 8555)"],
    ] satisfies Array<[CAProviderType, string, ("builtin" | undefined)?, ("accessOptional" | undefined)?]>
  ).map(([type, description, builtin, accessOptional]) => [
    type,
    {
      type: type,
      name: accessProvidersMap.get(type.split("-")[0])!.name,
      description: description,
      icon: accessProvidersMap.get(type.split("-")[0])!.icon,
      provider: type.split("-")[0] as AccessProviderType,
      builtin: builtin === "builtin",
      accessOptional: accessOptional === "accessOptional",
    },
  ])
);
// #endregion

// #region ACMEDns01Provider
export const ACME_DNS01_PROVIDERS = Object.freeze(
  /*
    注意：如果追加新的常量值，请保持以 ASCII 排序。
    NOTICE: If you add new constant, please keep ASCII order.
   */
  {
    ALIYUN: `${ACCESS_PROVIDERS.ALIYUN}`, // 兼容旧值，等同于 `ALIYUN_DNS`
    ALIYUN_DNS: `${ACCESS_PROVIDERS.ALIYUN}-dns`,
    ALIYUN_ESA: `${ACCESS_PROVIDERS.ALIYUN}-esa`,
    AWS: `${ACCESS_PROVIDERS.AWS}`, // 兼容旧值，等同于 `AWS_ROUTE53`
    AWS_LIGHTSAIL: `${ACCESS_PROVIDERS.AWS}-lightsail`,
    AWS_ROUTE53: `${ACCESS_PROVIDERS.AWS}-route53`,
    AZURE: `${ACCESS_PROVIDERS.AZURE}`, // 兼容旧值，等同于 `AZURE_DNS`
    AZURE_DNS: `${ACCESS_PROVIDERS.AZURE}-dns`,
    CLOUDFLARE: `${ACCESS_PROVIDERS.CLOUDFLARE}`,
    TENCENTCLOUD: `${ACCESS_PROVIDERS.TENCENTCLOUD}`, // 兼容旧值，等同于 `TENCENTCLOUD_DNS`
    TENCENTCLOUD_DNS: `${ACCESS_PROVIDERS.TENCENTCLOUD}-dns`,
    TENCENTCLOUD_EO: `${ACCESS_PROVIDERS.TENCENTCLOUD}-eo`,
  } as const
);

export type ACMEDns01ProviderType = (typeof ACME_DNS01_PROVIDERS)[keyof typeof ACME_DNS01_PROVIDERS];

export interface ACMEDns01Provider extends BaseProvider<string> {
  provider: string;
  aliases?: string[];
}

export const acmeDns01ProvidersMap: Map<string, ACMEDns01Provider> = new Map(
  /*
    注意：此处的顺序决定显示在前端的顺序。
    NOTICE: The following order determines the order displayed at the frontend.
   */
  (
    [
      [ACME_DNS01_PROVIDERS.ALIYUN_DNS, "provider.aliyun_dns", [ACME_DNS01_PROVIDERS.ALIYUN]],
      [ACME_DNS01_PROVIDERS.ALIYUN_ESA, "provider.aliyun_esa"],
      [ACME_DNS01_PROVIDERS.TENCENTCLOUD_DNS, "provider.tencentcloud_dns", [ACME_DNS01_PROVIDERS.TENCENTCLOUD]],
      [ACME_DNS01_PROVIDERS.TENCENTCLOUD_EO, "provider.tencentcloud_eo"],

      [ACME_DNS01_PROVIDERS.AWS_ROUTE53, "provider.aws_route53", [ACME_DNS01_PROVIDERS.AWS]],
      [ACME_DNS01_PROVIDERS.AWS_LIGHTSAIL, "provider.aws_lightsail"],
      [ACME_DNS01_PROVIDERS.AZURE_DNS, "provider.azure_dns", [ACME_DNS01_PROVIDERS.AZURE]],

      [ACME_DNS01_PROVIDERS.CLOUDFLARE, "provider.cloudflare"],
    ] satisfies Array<[ACMEDns01ProviderType, string, string[]?]>
  ).map(([type, name, aliases]) => [
    type,
    {
      type: type,
      aliases: aliases,
      name: name,
      icon: accessProvidersMap.get(type.split("-")[0])!.icon,
      provider: type.split("-")[0] as AccessProviderType,
      builtin: false,
    },
  ])
);
export const getACMEDns01Provider = (type: string): ACMEDns01Provider | undefined =>
  acmeDns01ProvidersMap.get(type) ?? Array.from(acmeDns01ProvidersMap.values()).find((provider) => provider.aliases?.includes(type));

export const matchesACMEDns01Access = (type: string, accessType: string): boolean => {
  const provider = getACMEDns01Provider(type);
  return provider != null && (provider.provider === accessType || getAccessProvider(accessType)?.type === provider.provider);
};

// #endregion

// #region ACMEHTTP01Provider
export const ACME_HTTP01_PROVIDERS = Object.freeze(
  /*
    注意：如果追加新的常量值，请保持以 ASCII 排序。
    NOTICE: If you add new constant, please keep ASCII order.
   */
  {
    LOCAL: `${ACCESS_PROVIDERS.LOCAL}`,
    FTP: `${ACCESS_PROVIDERS.FTP}`,
    S3: `${ACCESS_PROVIDERS.S3}`,
    SSH: `${ACCESS_PROVIDERS.SSH}`,
  } as const
);

export type ACMEHttp01ProviderType = (typeof ACME_HTTP01_PROVIDERS)[keyof typeof ACME_HTTP01_PROVIDERS];

export interface ACMEHttp01Provider extends BaseProviderWithAccess<ACMEHttp01ProviderType> {}

export const acmeHttp01ProvidersMap: Map<ACMEHttp01Provider["type"] | string, ACMEHttp01Provider> = new Map(
  /*
    注意：此处的顺序决定显示在前端的顺序。
    NOTICE: The following order determines the order displayed at the frontend.
   */
  (
    [
      [ACME_HTTP01_PROVIDERS.LOCAL, "provider.local", "builtin"],
      [ACME_HTTP01_PROVIDERS.SSH, "provider.ssh"],
      [ACME_HTTP01_PROVIDERS.FTP, "provider.ftp"],
      [ACME_HTTP01_PROVIDERS.S3, "provider.s3"],
    ] satisfies Array<[ACMEHttp01ProviderType, string, "builtin"] | [ACMEHttp01ProviderType, string]>
  ).map(([type, name, builtin]) => [
    type,
    {
      type: type,
      name: name,
      icon: accessProvidersMap.get(type.split("-")[0])!.icon,
      provider: type.split("-")[0] as AccessProviderType,
      builtin: builtin === "builtin",
    },
  ])
);
// #endregion

// #region DeploymentProvider
export const DEPLOYMENT_PROVIDERS = Object.freeze(
  /*
    注意：如果追加新的常量值，请保持以 ASCII 排序。
    NOTICE: If you add new constant, please keep ASCII order.
  */
  {
    ALIYUN_ALB: `${ACCESS_PROVIDERS.ALIYUN}-alb`,
    ALIYUN_APIGW: `${ACCESS_PROVIDERS.ALIYUN}-apigw`,
    ALIYUN_CAS: `${ACCESS_PROVIDERS.ALIYUN}-cas`,
    ALIYUN_CAS_DEPLOY: `${ACCESS_PROVIDERS.ALIYUN}-casdeploy`,
    ALIYUN_CDN: `${ACCESS_PROVIDERS.ALIYUN}-cdn`,
    ALIYUN_CLB: `${ACCESS_PROVIDERS.ALIYUN}-clb`,
    ALIYUN_DCDN: `${ACCESS_PROVIDERS.ALIYUN}-dcdn`,
    ALIYUN_DDOSPRO: `${ACCESS_PROVIDERS.ALIYUN}-ddospro`,
    ALIYUN_ESA: `${ACCESS_PROVIDERS.ALIYUN}-esa`,
    ALIYUN_ESA_SAAS: `${ACCESS_PROVIDERS.ALIYUN}-esasaas`,
    ALIYUN_FC: `${ACCESS_PROVIDERS.ALIYUN}-fc`,
    ALIYUN_GA: `${ACCESS_PROVIDERS.ALIYUN}-ga`,
    ALIYUN_LIVE: `${ACCESS_PROVIDERS.ALIYUN}-live`,
    ALIYUN_MSE: `${ACCESS_PROVIDERS.ALIYUN}-mse`,
    ALIYUN_NLB: `${ACCESS_PROVIDERS.ALIYUN}-nlb`,
    ALIYUN_OSS: `${ACCESS_PROVIDERS.ALIYUN}-oss`,
    ALIYUN_VOD: `${ACCESS_PROVIDERS.ALIYUN}-vod`,
    ALIYUN_WAF: `${ACCESS_PROVIDERS.ALIYUN}-waf`,
    AWS_ACM: `${ACCESS_PROVIDERS.AWS}-acm`,
    AWS_ALB: `${ACCESS_PROVIDERS.AWS}-alb`,
    AWS_AMPLIFY: `${ACCESS_PROVIDERS.AWS}-amplify`,
    AWS_APIGATEWAY: `${ACCESS_PROVIDERS.AWS}-apigateway`,
    AWS_CLB: `${ACCESS_PROVIDERS.AWS}-clb`,
    AWS_CLOUDFRONT: `${ACCESS_PROVIDERS.AWS}-cloudfront`,
    AWS_IAM: `${ACCESS_PROVIDERS.AWS}-iam`,
    AWS_NLB: `${ACCESS_PROVIDERS.AWS}-nlb`,
    AZURE_KEYVAULT: `${ACCESS_PROVIDERS.AZURE}-keyvault`,
    FTP: `${ACCESS_PROVIDERS.FTP}`,
    LOCAL: `${ACCESS_PROVIDERS.LOCAL}`,
    S3: `${ACCESS_PROVIDERS.S3}`,
    SSH: `${ACCESS_PROVIDERS.SSH}`,
    TENCENTCLOUD_CDN: `${ACCESS_PROVIDERS.TENCENTCLOUD}-cdn`,
    TENCENTCLOUD_CLB: `${ACCESS_PROVIDERS.TENCENTCLOUD}-clb`,
    TENCENTCLOUD_COS: `${ACCESS_PROVIDERS.TENCENTCLOUD}-cos`,
    TENCENTCLOUD_CSS: `${ACCESS_PROVIDERS.TENCENTCLOUD}-css`,
    TENCENTCLOUD_DDOSPRO: `${ACCESS_PROVIDERS.TENCENTCLOUD}-ddospro`,
    TENCENTCLOUD_ECDN: `${ACCESS_PROVIDERS.TENCENTCLOUD}-ecdn`,
    TENCENTCLOUD_EO: `${ACCESS_PROVIDERS.TENCENTCLOUD}-eo`,
    TENCENTCLOUD_EOMAKERS: `${ACCESS_PROVIDERS.TENCENTCLOUD}-eomakers`,
    TENCENTCLOUD_GAAP: `${ACCESS_PROVIDERS.TENCENTCLOUD}-gaap`,
    TENCENTCLOUD_GA2: `${ACCESS_PROVIDERS.TENCENTCLOUD}-ga2`,
    TENCENTCLOUD_SCF: `${ACCESS_PROVIDERS.TENCENTCLOUD}-scf`,
    TENCENTCLOUD_SSL: `${ACCESS_PROVIDERS.TENCENTCLOUD}-ssl`,
    TENCENTCLOUD_SSL_DEPLOY: `${ACCESS_PROVIDERS.TENCENTCLOUD}-ssldeploy`,
    TENCENTCLOUD_SSL_UPDATE: `${ACCESS_PROVIDERS.TENCENTCLOUD}-sslupdate`,
    TENCENTCLOUD_TSE: `${ACCESS_PROVIDERS.TENCENTCLOUD}-tse`,
    TENCENTCLOUD_VOD: `${ACCESS_PROVIDERS.TENCENTCLOUD}-vod`,
    TENCENTCLOUD_WAF: `${ACCESS_PROVIDERS.TENCENTCLOUD}-waf`,
    WEBHOOK: `${ACCESS_PROVIDERS.WEBHOOK}`,
  } as const
);

export type DeploymentProviderType = (typeof DEPLOYMENT_PROVIDERS)[keyof typeof DEPLOYMENT_PROVIDERS];

export const DEPLOYMENT_CATEGORIES = Object.freeze({
  ALL: "all",
  CDN: "cdn",
  STORAGE: "storage",
  LOADBALANCE: "loadbalance",
  FIREWALL: "firewall",
  AV: "av",
  ACCELERATOR: "accelerator",
  APIGATEWAY: "apigw",
  SERVERLESS: "serverless",
  WEBSITE: "website",
  SSL: "ssl",
  OTHER: "other",
} as const);

export type DeploymentCategoryType = (typeof DEPLOYMENT_CATEGORIES)[keyof typeof DEPLOYMENT_CATEGORIES];

export interface DeploymentProvider extends BaseProviderWithAccess<DeploymentProviderType> {
  category: DeploymentCategoryType;
}

export const deploymentProvidersMap: Map<DeploymentProvider["type"] | string, DeploymentProvider> = new Map(
  /*
     注意：此处的顺序决定显示在前端的顺序。
     NOTICE: The following order determines the order displayed at the frontend.
    */
  (
    [
      [DEPLOYMENT_PROVIDERS.LOCAL, "provider.local", DEPLOYMENT_CATEGORIES.OTHER, "builtin"],
      [DEPLOYMENT_PROVIDERS.SSH, "provider.ssh", DEPLOYMENT_CATEGORIES.OTHER],
      [DEPLOYMENT_PROVIDERS.FTP, "provider.ftp", DEPLOYMENT_CATEGORIES.OTHER],
      [DEPLOYMENT_PROVIDERS.WEBHOOK, "provider.webhook", DEPLOYMENT_CATEGORIES.OTHER],
      [DEPLOYMENT_PROVIDERS.S3, "provider.s3_upload", DEPLOYMENT_CATEGORIES.STORAGE],
      [DEPLOYMENT_PROVIDERS.ALIYUN_OSS, "provider.aliyun_oss", DEPLOYMENT_CATEGORIES.STORAGE],
      [DEPLOYMENT_PROVIDERS.ALIYUN_CDN, "provider.aliyun_cdn", DEPLOYMENT_CATEGORIES.CDN],
      [DEPLOYMENT_PROVIDERS.ALIYUN_DCDN, "provider.aliyun_dcdn", DEPLOYMENT_CATEGORIES.CDN],
      [DEPLOYMENT_PROVIDERS.ALIYUN_ESA, "provider.aliyun_esa", DEPLOYMENT_CATEGORIES.CDN],
      [DEPLOYMENT_PROVIDERS.ALIYUN_ESA_SAAS, "provider.aliyun_esa_saas", DEPLOYMENT_CATEGORIES.CDN],
      [DEPLOYMENT_PROVIDERS.ALIYUN_CLB, "provider.aliyun_clb", DEPLOYMENT_CATEGORIES.LOADBALANCE],
      [DEPLOYMENT_PROVIDERS.ALIYUN_ALB, "provider.aliyun_alb", DEPLOYMENT_CATEGORIES.LOADBALANCE],
      [DEPLOYMENT_PROVIDERS.ALIYUN_NLB, "provider.aliyun_nlb", DEPLOYMENT_CATEGORIES.LOADBALANCE],
      [DEPLOYMENT_PROVIDERS.ALIYUN_WAF, "provider.aliyun_waf", DEPLOYMENT_CATEGORIES.FIREWALL],
      [DEPLOYMENT_PROVIDERS.ALIYUN_DDOSPRO, "provider.aliyun_ddospro", DEPLOYMENT_CATEGORIES.FIREWALL],
      [DEPLOYMENT_PROVIDERS.ALIYUN_LIVE, "provider.aliyun_live", DEPLOYMENT_CATEGORIES.AV],
      [DEPLOYMENT_PROVIDERS.ALIYUN_VOD, "provider.aliyun_vod", DEPLOYMENT_CATEGORIES.AV],
      [DEPLOYMENT_PROVIDERS.ALIYUN_FC, "provider.aliyun_fc", DEPLOYMENT_CATEGORIES.SERVERLESS],
      [DEPLOYMENT_PROVIDERS.ALIYUN_APIGW, "provider.aliyun_apigw", DEPLOYMENT_CATEGORIES.APIGATEWAY],
      [DEPLOYMENT_PROVIDERS.ALIYUN_MSE, "provider.aliyun_mse", DEPLOYMENT_CATEGORIES.APIGATEWAY],
      [DEPLOYMENT_PROVIDERS.ALIYUN_GA, "provider.aliyun_ga", DEPLOYMENT_CATEGORIES.ACCELERATOR],
      [DEPLOYMENT_PROVIDERS.ALIYUN_CAS, "provider.aliyun_cas_upload", DEPLOYMENT_CATEGORIES.SSL],
      [DEPLOYMENT_PROVIDERS.ALIYUN_CAS_DEPLOY, "provider.aliyun_cas_deploy", DEPLOYMENT_CATEGORIES.SSL],
      [DEPLOYMENT_PROVIDERS.TENCENTCLOUD_COS, "provider.tencentcloud_cos", DEPLOYMENT_CATEGORIES.STORAGE],
      [DEPLOYMENT_PROVIDERS.TENCENTCLOUD_CDN, "provider.tencentcloud_cdn", DEPLOYMENT_CATEGORIES.CDN],
      [DEPLOYMENT_PROVIDERS.TENCENTCLOUD_ECDN, "provider.tencentcloud_ecdn", DEPLOYMENT_CATEGORIES.CDN],
      [DEPLOYMENT_PROVIDERS.TENCENTCLOUD_EO, "provider.tencentcloud_eo", DEPLOYMENT_CATEGORIES.CDN],
      [DEPLOYMENT_PROVIDERS.TENCENTCLOUD_EOMAKERS, "provider.tencentcloud_eomakers", DEPLOYMENT_CATEGORIES.CDN],
      [DEPLOYMENT_PROVIDERS.TENCENTCLOUD_CLB, "provider.tencentcloud_clb", DEPLOYMENT_CATEGORIES.LOADBALANCE],
      [DEPLOYMENT_PROVIDERS.TENCENTCLOUD_WAF, "provider.tencentcloud_waf", DEPLOYMENT_CATEGORIES.FIREWALL],
      [DEPLOYMENT_PROVIDERS.TENCENTCLOUD_DDOSPRO, "provider.tencentcloud_ddospro", DEPLOYMENT_CATEGORIES.FIREWALL],
      [DEPLOYMENT_PROVIDERS.TENCENTCLOUD_CSS, "provider.tencentcloud_css", DEPLOYMENT_CATEGORIES.AV],
      [DEPLOYMENT_PROVIDERS.TENCENTCLOUD_VOD, "provider.tencentcloud_vod", DEPLOYMENT_CATEGORIES.AV],
      [DEPLOYMENT_PROVIDERS.TENCENTCLOUD_SCF, "provider.tencentcloud_scf", DEPLOYMENT_CATEGORIES.SERVERLESS],
      [DEPLOYMENT_PROVIDERS.TENCENTCLOUD_TSE, "provider.tencentcloud_tse", DEPLOYMENT_CATEGORIES.APIGATEWAY],
      [DEPLOYMENT_PROVIDERS.TENCENTCLOUD_GAAP, "provider.tencentcloud_gaap", DEPLOYMENT_CATEGORIES.ACCELERATOR],
      [DEPLOYMENT_PROVIDERS.TENCENTCLOUD_GA2, "provider.tencentcloud_ga2", DEPLOYMENT_CATEGORIES.ACCELERATOR],
      [DEPLOYMENT_PROVIDERS.TENCENTCLOUD_SSL, "provider.tencentcloud_ssl_upload", DEPLOYMENT_CATEGORIES.SSL],
      [DEPLOYMENT_PROVIDERS.TENCENTCLOUD_SSL_DEPLOY, "provider.tencentcloud_ssl_deploy", DEPLOYMENT_CATEGORIES.SSL],
      [DEPLOYMENT_PROVIDERS.TENCENTCLOUD_SSL_UPDATE, "provider.tencentcloud_ssl_update", DEPLOYMENT_CATEGORIES.SSL],
      [DEPLOYMENT_PROVIDERS.AWS_CLOUDFRONT, "provider.aws_cloudfront", DEPLOYMENT_CATEGORIES.CDN],
      [DEPLOYMENT_PROVIDERS.AWS_CLB, "provider.aws_clb", DEPLOYMENT_CATEGORIES.LOADBALANCE],
      [DEPLOYMENT_PROVIDERS.AWS_ALB, "provider.aws_alb", DEPLOYMENT_CATEGORIES.LOADBALANCE],
      [DEPLOYMENT_PROVIDERS.AWS_NLB, "provider.aws_nlb", DEPLOYMENT_CATEGORIES.LOADBALANCE],
      [DEPLOYMENT_PROVIDERS.AWS_APIGATEWAY, "provider.aws_apigateway", DEPLOYMENT_CATEGORIES.APIGATEWAY],
      [DEPLOYMENT_PROVIDERS.AWS_AMPLIFY, "provider.aws_amplify", DEPLOYMENT_CATEGORIES.WEBSITE],
      [DEPLOYMENT_PROVIDERS.AWS_ACM, "provider.aws_acm", DEPLOYMENT_CATEGORIES.SSL],
      [DEPLOYMENT_PROVIDERS.AWS_IAM, "provider.aws_iam", DEPLOYMENT_CATEGORIES.SSL],
      [DEPLOYMENT_PROVIDERS.AZURE_KEYVAULT, "provider.azure_keyvault", DEPLOYMENT_CATEGORIES.SSL],
    ] satisfies Array<[DeploymentProviderType, string, DeploymentCategoryType, "builtin"] | [DeploymentProviderType, string, DeploymentCategoryType]>
  ).map(([type, name, category, builtin]) => [
    type,
    {
      type: type,
      name: name,
      icon: accessProvidersMap.get(type.split("-")[0])!.icon,
      provider: type.split("-")[0] as AccessProviderType,
      category: category,
      builtin: builtin === "builtin",
    },
  ])
);
// #endregion

// #region PurgeProvider
export interface PurgeProvider extends BaseProvider<string> {
  provider: string;
}

export const purgeProvidersMap = new Map<string, PurgeProvider>();
// #endregion

// #region NotificationProvider
export const NOTIFICATION_PROVIDERS = Object.freeze({
  EMAIL: ACCESS_PROVIDERS.EMAIL,
  WEBHOOK: ACCESS_PROVIDERS.WEBHOOK,
} as const);

export interface NotificationProvider extends BaseProvider<string> {
  provider: string;
}

export const notificationProvidersMap = new Map<string, NotificationProvider>(
  [NOTIFICATION_PROVIDERS.EMAIL, NOTIFICATION_PROVIDERS.WEBHOOK].map((type) => [
    type,
    {
      type,
      name: `provider.${type}`,
      icon: withBasePath(`/imgs/providers/${type}.svg`),
      provider: type,
      builtin: false,
    },
  ])
);

// #endregion
