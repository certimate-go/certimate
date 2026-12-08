import { createContext, useContext, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useMount } from "ahooks";
import { App, Button, Card, Form, Input, Select, Skeleton } from "antd";
import { createSchemaFieldRule } from "antd-zod";
import { produce } from "immer";
import { z } from "zod";

import PageHeader from "@/components/PageHeader";
import PageSection from "@/components/PageSection";
import Show from "@/components/Show";
import Tips from "@/components/Tips";
import { type CAProviderType, CA_PROVIDERS, caProvidersMap } from "@/domain/provider";
import { type SSLProviderSettingsContent } from "@/domain/settings";
import { useAntdForm, useZustandShallowSelector } from "@/hooks";
import { useSSLProviderSettingsStore } from "@/stores/settings";
import { mergeCls } from "@/utils/css";
import { unwrapErrMsg } from "@/utils/error";

const ACMEAuthorities = () => {
  const { t } = useTranslation();

  const { message, notification } = App.useApp();

  const { settings, loading, loadSettings, saveSettings } = useSSLProviderSettingsStore(
    useZustandShallowSelector(["settings", "loading", "loadSettings", "saveSettings"])
  );
  useMount(() => loadSettings());

  const updateContextSettings = async (settings: SSLProviderSettingsContent) => {
    try {
      await saveSettings(settings);

      message.success(t("common.text.operation_succeeded"));
    } catch (err) {
      notification.error({ title: t("common.text.request_error"), description: unwrapErrMsg(err) });
    }
  };

  return (
    <div className="px-6 py-4">
      <div className="container">
        <PageHeader title={t("acme.ca.heading")} description={t("acme.ca.subheading")} />
      </div>

      <div className="container">
        <InternalSettingsContext.Provider
          value={{
            loading: loading,
            settings: settings!,
            updateSettings: updateContextSettings,
          }}
        >
          <div className="space-y-6 overflow-hidden">
            <div>
              <Tips message={<span dangerouslySetInnerHTML={{ __html: t("acme.ca.tips") }}></span>} />
            </div>

            <InternalSettings />
          </div>
        </InternalSettingsContext.Provider>
      </div>
    </div>
  );
};

const InternalSettings = () => {
  const { t } = useTranslation();

  const { loading, settings } = useContext(InternalSettingsContext);

  const formSchema = z.object({
    provider: z.string().nonempty(),
    configs: z.object().nullish(),
  });
  const formRule = createSchemaFieldRule(formSchema);
  const [formInst] = Form.useForm<z.infer<typeof formSchema>>();

  const providers = caProvidersMap
    .values()
    .toArray()
    .map((item) => {
      return {
        value: item.type,
        name: t(item.name),
        description: item.description,
        icon: item.icon,
      };
    });
  const [providerValue, setProviderValue] = useState(settings.provider);

  useEffect(() => {
    setProviderValue(settings.provider);
  }, [settings.provider]);

  return (
    <PageSection>
      <PageSection.Card title={t("acme.ca.sslprovider.title")}>
        <Show when={!loading} fallback={<Skeleton active />}>
          <Form form={formInst} layout="vertical" initialValues={{ provider: providerValue }}>
            <Form.Item
              name="provider"
              label={t("acme.ca.sslprovider.form.provider.label")}
              extra={t("acme.ca.sslprovider.form.provider.help")}
              rules={[formRule]}
            >
              <div className="flex w-full flex-wrap items-center gap-4">
                {providers.map((provider) => (
                  <Card
                    key={provider.value}
                    className={mergeCls("relative overflow-hidden w-full sm:w-[280px] md:w-[240px]", { ["border-primary"]: providerValue === provider.value })}
                    styles={{ body: { padding: 0 } }}
                    hoverable
                    onClick={() => setProviderValue(provider.value)}
                  >
                    <div className="relative z-1 px-3 py-4">
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <img src={provider.icon} className="size-8" />
                        </div>
                        <div className="flex-1 overflow-hidden">
                          <div className="truncate">{provider.name}</div>
                          <div className="mt-1 truncate text-xs">{provider.description}</div>
                        </div>
                      </div>
                    </div>
                    {providerValue === provider.value && <div className="absolute top-0 left-0 size-full bg-primary opacity-20"></div>}
                  </Card>
                ))}
              </div>
            </Form.Item>
          </Form>

          <div className="md:max-w-160">
            {(() => {
              switch (providerValue) {
                case CA_PROVIDERS.LETSENCRYPT:
                  return <InternalFormProviderLetsEncrypt />;
                case CA_PROVIDERS.LETSENCRYPTSTAGING:
                  return <InternalFormProviderLetsEncryptStaging />;
                case CA_PROVIDERS.ACTALISSSL:
                  return <InternalFormProviderActalisSSL />;
                case CA_PROVIDERS.DIGICERT:
                  return <InternalFormProviderDigiCert />;
                case CA_PROVIDERS.GLOBALSIGNATLAS:
                  return <InternalFormProviderGlobalSignAtlas />;
                case CA_PROVIDERS.GOOGLETRUSTSERVICES:
                  return <InternalFormProviderGoogleTrustServices />;
                case CA_PROVIDERS.LITESSL:
                  return <InternalFormProviderLiteSSL />;
                case CA_PROVIDERS.SECTIGO:
                  return <InternalFormProviderSectigo />;
                case CA_PROVIDERS.SSLCOM:
                  return <InternalFormProviderSSLCom />;
                case CA_PROVIDERS.ZEROSSL:
                  return <InternalFormProviderZeroSSL />;
                case CA_PROVIDERS.ACMECA:
                  return <InternalFormProviderACMECA />;
                default:
                  return null;
              }
            })()}
          </div>
        </Show>
      </PageSection.Card>
    </PageSection>
  );
};

const InternalSettingsContext = createContext(
  {} as {
    loading: boolean;
    settings: SSLProviderSettingsContent;
    updateSettings: (settings: SSLProviderSettingsContent) => Promise<void>;
  }
);

const InternalSharedForm = ({ children, provider }: { children?: React.ReactNode; provider: CAProviderType }) => {
  const { t } = useTranslation();

  const { settings, updateSettings } = useContext(InternalSettingsContext);

  const { form: formInst, formProps } = useAntdForm<NonNullable<unknown>>({
    initialValues: settings?.configs?.[provider],
    onSubmit: async (values) => {
      setFormPending(true);

      try {
        const newSettings = produce(settings, (draft) => {
          draft.provider = provider;
          draft.configs ??= {} as SSLProviderSettingsContent["configs"];
          draft.configs[provider] = values;
        });
        await updateSettings(newSettings);
      } finally {
        setFormPending(false);
      }

      setFormChanged(false);
    },
  });
  const [formPending, setFormPending] = useState(false);
  const [formChanged, setFormChanged] = useState(false);

  useEffect(() => {
    setFormChanged(provider !== settings?.provider);
  }, [provider, settings?.provider]);

  const handleFormChange = () => {
    setFormChanged(true);
  };

  return (
    <Form {...formProps} form={formInst} disabled={formPending} layout="vertical" onValuesChange={handleFormChange}>
      {children}
      <Form.Item noStyle>
        <Button type="primary" htmlType="submit" disabled={!formChanged} loading={formPending}>
          {t("common.button.save")}
        </Button>
      </Form.Item>
    </Form>
  );
};

const InternalSharedFormEabFields = ({ provider }: { provider: CAProviderType }) => {
  const { t, i18n } = useTranslation();

  const accessOptional = caProvidersMap.get(provider)?.accessOptional ?? false;
  const hasGuide = i18n.exists(`access.form.${provider}_eab.guide`);
  const hasAutoGuide = accessOptional && i18n.exists(`access.form.${provider}_eab_auto.guide`);

  const formSchema = z
    .object({
      eabKid: accessOptional ? z.string().nullish() : z.string().nonempty(),
      eabHmacKey: accessOptional ? z.string().nullish() : z.string().nonempty(),
    })
    .superRefine((values, ctx) => {
      if (!accessOptional) return;

      const eabKid = values.eabKid ?? "";
      const eabHmacKey = values.eabHmacKey ?? "";
      if (!!eabKid === !!eabHmacKey) return;

      ctx.addIssue({
        code: "custom",
        message: t("access.form.shared_acme_eab_pair.errmsg"),
        path: [!eabKid ? "eabKid" : "eabHmacKey"],
      });
    });
  const formRule = createSchemaFieldRule(formSchema);

  return (
    <>
      <Form.Item name="eabKid" dependencies={["eabHmacKey"]} label={t("access.form.shared_acme_eab_kid.label")} rules={[formRule]}>
        <Input allowClear={accessOptional} autoComplete="new-password" placeholder={t("access.form.shared_acme_eab_kid.placeholder")} />
      </Form.Item>

      <Form.Item name="eabHmacKey" dependencies={["eabKid"]} label={t("access.form.shared_acme_eab_hmac_key.label")} rules={[formRule]}>
        <Input.Password allowClear={accessOptional} autoComplete="new-password" placeholder={t("access.form.shared_acme_eab_hmac_key.placeholder")} />
      </Form.Item>

      <Form.Item hidden={!hasAutoGuide}>
        <Tips message={<span dangerouslySetInnerHTML={{ __html: t(`access.form.${provider}_eab_auto.guide`) }}></span>} />
      </Form.Item>

      <Form.Item hidden={!hasGuide}>
        <Tips message={<span dangerouslySetInnerHTML={{ __html: t(`access.form.${provider}_eab.guide`) }}></span>} />
      </Form.Item>
    </>
  );
};

const InternalFormProviderLetsEncrypt = () => {
  return <InternalSharedForm provider={CA_PROVIDERS.LETSENCRYPT} />;
};

const InternalFormProviderLetsEncryptStaging = () => {
  const { t } = useTranslation();

  return (
    <InternalSharedForm provider={CA_PROVIDERS.LETSENCRYPTSTAGING}>
      <Form.Item>
        <Tips message={<span dangerouslySetInnerHTML={{ __html: t("acme.ca.sslprovider.form.letsencryptstaging_alert") }}></span>} />
      </Form.Item>
    </InternalSharedForm>
  );
};

const InternalFormProviderActalisSSL = () => {
  return (
    <InternalSharedForm provider={CA_PROVIDERS.ACTALISSSL}>
      <InternalSharedFormEabFields provider={CA_PROVIDERS.ACTALISSSL} />
    </InternalSharedForm>
  );
};

const InternalFormProviderDigiCert = () => {
  return (
    <InternalSharedForm provider={CA_PROVIDERS.DIGICERT}>
      <InternalSharedFormEabFields provider={CA_PROVIDERS.DIGICERT} />
    </InternalSharedForm>
  );
};

const InternalFormProviderGlobalSignAtlas = () => {
  return (
    <InternalSharedForm provider={CA_PROVIDERS.GLOBALSIGNATLAS}>
      <InternalSharedFormEabFields provider={CA_PROVIDERS.GLOBALSIGNATLAS} />
    </InternalSharedForm>
  );
};

const InternalFormProviderGoogleTrustServices = () => {
  return (
    <InternalSharedForm provider={CA_PROVIDERS.GOOGLETRUSTSERVICES}>
      <InternalSharedFormEabFields provider={CA_PROVIDERS.GOOGLETRUSTSERVICES} />
    </InternalSharedForm>
  );
};

const InternalFormProviderLiteSSL = () => {
  return (
    <InternalSharedForm provider={CA_PROVIDERS.LITESSL}>
      <InternalSharedFormEabFields provider={CA_PROVIDERS.LITESSL} />
    </InternalSharedForm>
  );
};

const InternalFormProviderSectigo = () => {
  const { t } = useTranslation();

  const formSchema = z.object({
    validationType: z.string().nonempty(),
  });
  const formRule = createSchemaFieldRule(formSchema);

  return (
    <InternalSharedForm provider={CA_PROVIDERS.SECTIGO}>
      <Form.Item name="validationType" initialValue="dv" label={t("access.form.sectigo_validation_type.label")} rules={[formRule]}>
        <Select
          options={["dv", "ov", "ev"].map((s) => ({
            label: t(`access.form.sectigo_validation_type.option.${s}.label`),
            value: s,
          }))}
          placeholder={t("access.form.sectigo_validation_type.placeholder")}
        />
      </Form.Item>

      <InternalSharedFormEabFields provider={CA_PROVIDERS.SECTIGO} />
    </InternalSharedForm>
  );
};

const InternalFormProviderSSLCom = () => {
  return (
    <InternalSharedForm provider={CA_PROVIDERS.SSLCOM}>
      <InternalSharedFormEabFields provider={CA_PROVIDERS.SSLCOM} />
    </InternalSharedForm>
  );
};

const InternalFormProviderZeroSSL = () => {
  return (
    <InternalSharedForm provider={CA_PROVIDERS.ZEROSSL}>
      <InternalSharedFormEabFields provider={CA_PROVIDERS.ZEROSSL} />
    </InternalSharedForm>
  );
};

const InternalFormProviderACMECA = () => {
  const { t } = useTranslation();

  const formSchema = z.object({
    endpoint: z.url({ protocol: z.core.regexes.httpProtocol }),
    eabKid: z.string().nullish(),
    eabHmacKey: z.string().nullish(),
  });
  const formRule = createSchemaFieldRule(formSchema);

  return (
    <InternalSharedForm provider={CA_PROVIDERS.ACMECA}>
      <Form.Item
        name="endpoint"
        label={t("access.form.acmeca_endpoint.label")}
        rules={[formRule]}
        tooltip={<span dangerouslySetInnerHTML={{ __html: t("access.form.acmeca_endpoint.tooltip") }}></span>}
      >
        <Input placeholder={t("access.form.acmeca_endpoint.placeholder")} />
      </Form.Item>

      <Form.Item
        name="eabKid"
        label={t("access.form.acmeca_eab_kid.label")}
        rules={[formRule]}
        tooltip={<span dangerouslySetInnerHTML={{ __html: t("access.form.acmeca_eab_kid.tooltip") }}></span>}
      >
        <Input autoComplete="new-password" placeholder={t("access.form.acmeca_eab_kid.placeholder")} />
      </Form.Item>

      <Form.Item
        name="eabHmacKey"
        label={t("access.form.acmeca_eab_hmac_key.label")}
        rules={[formRule]}
        tooltip={<span dangerouslySetInnerHTML={{ __html: t("access.form.acmeca_eab_hmac_key.tooltip") }}></span>}
      >
        <Input.Password autoComplete="new-password" placeholder={t("access.form.acmeca_eab_hmac_key.placeholder")} />
      </Form.Item>
    </InternalSharedForm>
  );
};

export default ACMEAuthorities;
