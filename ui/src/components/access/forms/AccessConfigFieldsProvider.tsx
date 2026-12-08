import { useEffect, useState } from "react";

import { type ProviderSchemaEnvelope, getProviderSchema } from "@/api/providerschema";
import SchemaConfigFields from "@/components/workflow/designer/forms/SchemaConfigFields";
import { ACCESS_PROVIDERS, type AccessProviderType } from "@/domain/provider";
import { usePluginCatalogStore } from "@/stores/pluginCatalog";

import AccessConfigFieldsProviderACMECA from "./AccessConfigFieldsProviderACMECA";
import AccessConfigFieldsProviderActalisSSL from "./AccessConfigFieldsProviderActalisSSL";
import AccessConfigFieldsProviderAWS from "./AccessConfigFieldsProviderAWS";
import AccessConfigFieldsProviderAzure from "./AccessConfigFieldsProviderAzure";
import AccessConfigFieldsProviderCloudflare from "./AccessConfigFieldsProviderCloudflare";
import AccessConfigFieldsProviderDigiCert from "./AccessConfigFieldsProviderDigiCert";
import AccessConfigFieldsProviderEmail from "./AccessConfigFieldsProviderEmail";
import AccessConfigFieldsProviderFTP from "./AccessConfigFieldsProviderFTP";
import AccessConfigFieldsProviderGlobalSignAtlas from "./AccessConfigFieldsProviderGlobalSignAtlas";
import AccessConfigFieldsProviderGoogleTrustServices from "./AccessConfigFieldsProviderGoogleTrustServices";
import AccessConfigFieldsProviderLiteSSL from "./AccessConfigFieldsProviderLiteSSL";
import AccessConfigFieldsProviderS3 from "./AccessConfigFieldsProviderS3";
import AccessConfigFieldsProviderSectigo from "./AccessConfigFieldsProviderSectigo";
import AccessConfigFieldsProviderSSH from "./AccessConfigFieldsProviderSSH";
import AccessConfigFieldsProviderSSLCom from "./AccessConfigFieldsProviderSSLCom";
import AccessConfigFieldsProviderTencentCloud from "./AccessConfigFieldsProviderTencentCloud";
import AccessConfigFieldsProviderWebhook from "./AccessConfigFieldsProviderWebhook";
import AccessConfigFieldsProviderZeroSSL from "./AccessConfigFieldsProviderZeroSSL";

const providerComponentMap: Partial<Record<AccessProviderType, React.ComponentType<any>>> = {
  /*
    注意：如果追加新的子组件，请保持以 ASCII 排序。
    NOTICE: If you add new child component, please keep ASCII order.
    */
  [ACCESS_PROVIDERS.ACMECA]: AccessConfigFieldsProviderACMECA,
  [ACCESS_PROVIDERS.ACTALISSSL]: AccessConfigFieldsProviderActalisSSL,
  [ACCESS_PROVIDERS.AWS]: AccessConfigFieldsProviderAWS,
  [ACCESS_PROVIDERS.AZURE]: AccessConfigFieldsProviderAzure,
  [ACCESS_PROVIDERS.CLOUDFLARE]: AccessConfigFieldsProviderCloudflare,
  [ACCESS_PROVIDERS.DIGICERT]: AccessConfigFieldsProviderDigiCert,
  [ACCESS_PROVIDERS.EMAIL]: AccessConfigFieldsProviderEmail,
  [ACCESS_PROVIDERS.FTP]: AccessConfigFieldsProviderFTP,
  [ACCESS_PROVIDERS.GLOBALSIGNATLAS]: AccessConfigFieldsProviderGlobalSignAtlas,
  [ACCESS_PROVIDERS.GOOGLETRUSTSERVICES]: AccessConfigFieldsProviderGoogleTrustServices,
  [ACCESS_PROVIDERS.LITESSL]: AccessConfigFieldsProviderLiteSSL,
  [ACCESS_PROVIDERS.S3]: AccessConfigFieldsProviderS3,
  [ACCESS_PROVIDERS.SECTIGO]: AccessConfigFieldsProviderSectigo,
  [ACCESS_PROVIDERS.SSLCOM]: AccessConfigFieldsProviderSSLCom,
  [ACCESS_PROVIDERS.SSH]: AccessConfigFieldsProviderSSH,
  [ACCESS_PROVIDERS.TENCENTCLOUD]: AccessConfigFieldsProviderTencentCloud,
  [ACCESS_PROVIDERS.WEBHOOK]: AccessConfigFieldsProviderWebhook,
  [ACCESS_PROVIDERS.ZEROSSL]: AccessConfigFieldsProviderZeroSSL,
};

const useComponent = (provider: string | undefined, { initProps }: { initProps?: (provider: string) => object }) => {
  const [result, setResult] = useState<{
    provider: string;
    catalogVersion: number;
    status: "ready" | "unavailable";
    envelope?: ProviderSchemaEnvelope;
  }>();
  const catalogVersion = usePluginCatalogStore((s) => s.version);

  useEffect(() => {
    if (!provider) return;

    let cancelled = false;
    void getProviderSchema(provider, "access").then((envelope) => {
      if (cancelled) return;
      setResult((previous) => ({
        provider,
        catalogVersion,
        status: envelope ? "ready" : "unavailable",
        envelope: envelope ?? (previous?.provider === provider ? previous.envelope : undefined),
      }));
    });
    return () => {
      cancelled = true;
    };
  }, [provider, catalogVersion]);

  const matched = result?.provider === provider ? result : undefined;
  const envelope = matched?.envelope;
  const schemaStatus = matched?.catalogVersion === catalogVersion ? matched.status : "loading";

  if (envelope) return { schemaStatus, fields: <SchemaConfigFields key={provider} envelope={envelope} /> };
  const Component = provider ? providerComponentMap[provider as AccessProviderType] : undefined;
  return { schemaStatus, fields: Component && provider ? <Component {...initProps?.(provider)} /> : null };
};

const _default = {
  useComponent,
};

export default _default;
