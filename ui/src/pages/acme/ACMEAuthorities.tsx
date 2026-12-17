import { createContext, useContext, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { IconChevronDown, IconCircleCheck, IconReload, IconRobot } from "@tabler/icons-react";
import { useMount } from "ahooks";
import { App, Button, Card, Collapse, Flex, Form, Input, Select, Tag, theme } from "antd";
import { createSchemaFieldRule } from "antd-zod";
import { produce } from "immer";
import { z } from "zod";

import Empty from "@/components/Empty";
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

  const { message, modal, notification } = App.useApp();

  const { settings, loading, loadedAtOnce, loadSettings, saveSettings } = useSSLProviderSettingsStore(
    useZustandShallowSelector(["settings", "loading", "loadedAtOnce", "loadSettings", "saveSettings"])
  );
  useMount(() => loadSettings());

  const updateContextSettings = async ({ provider: newProvider, configs: newConfigs }: SSLProviderSettingsContent) => {
    const isProviderChanged = settings?.provider !== newProvider;
    try {
      await saveSettings({ ...settings, provider: newProvider, configs: newConfigs });

      message.success(t("common.text.operation_succeeded"));

      if (isProviderChanged) {
        modal.info({
          title: t("common.text.prompt"),
          content: <div dangerouslySetInnerHTML={{ __html: t("acme.ca.sslprovider.text.saved_prompt") }} />,
        });
      }
    } catch (err) {
      notification.error({ title: t("common.text.request_error"), description: unwrapErrMsg(err) });
    }
  };

  const handleReloadClick = () => {
    loadSettings();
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
          <Show
            when={loading || loadedAtOnce}
            fallback={
              <Card>
                <Empty
                  className="py-24"
                  title={t("common.text.nodata_failed")}
                  description={unwrapErrMsg(null)}
                  icon={<IconRobot size={24} />}
                  extra={
                    <Button className="text-inherit" icon={<IconReload size="1.25em" />} onClick={handleReloadClick}>
                      {t("common.button.reload")}
                    </Button>
                  }
                />
              </Card>
            }
          >
            <InternalSettings />
          </Show>
        </InternalSettingsContext.Provider>
      </div>
    </div>
  );
};

const InternalSettings = () => {
  const { t } = useTranslation();

  const { token: themeToken } = theme.useToken();

  const { loading, settings } = useContext(InternalSettingsContext);

  const [activeKey, setActiveKey] = useState<string | undefined>(settings.provider);
  useEffect(() => setActiveKey((prev) => prev || settings.provider), [settings.provider]);

  const handleCollapseChange = (keys: string[]) => {
    setActiveKey(keys.at(-1));
  };

  return (
    <PageSection>
      <PageSection.Card title={t("acme.ca.sslprovider.title")} description={t("acme.ca.sslprovider.subtitle")} loading={loading}>
        <div className="flex flex-col gap-4">
          {caProvidersMap
            .values()
            .toArray()
            .map((provider) => (
              <Collapse
                key={provider.type}
                styles={{
                  root: { backgroundColor: themeToken.colorBgContainer },
                }}
                activeKey={activeKey ? [activeKey] : []}
                items={[
                  {
                    key: provider.type,
                    label: (
                      <div className="relative z-1">
                        <div className="flex items-center justify-between gap-4">
                          <div>
                            <img src={provider.icon} className="size-8" />
                          </div>
                          <div className="flex-1 overflow-hidden">
                            <div className="truncate">{t(provider.name)}</div>
                            <div className="mt-1 truncate text-xs">{provider.description}</div>
                          </div>
                          <div>
                            <Flex align="center" gap="small">
                              {provider.type === settings.provider && (
                                <Tag className="px-2 py-px" color={themeToken.colorPrimary} icon={<IconCircleCheck size="1em" />}>
                                  {t("acme.ca.sslprovider.text.default")}
                                </Tag>
                              )}
                              <Button
                                size="small"
                                onClick={(e) => {
                                  setActiveKey(provider.type);
                                  e.stopPropagation();
                                }}
                              >
                                {t("acme.ca.sslprovider.actions.configure.button")}
                              </Button>
                              <IconChevronDown className={mergeCls("transition-transform", { ["rotate-180"]: activeKey === provider.type })} size="1.25em" />
                            </Flex>
                          </div>
                        </div>
                      </div>
                    ),
                    children: (
                      <div>
                        {(() => {
                          switch (provider.type) {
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
                    ),
                    showArrow: false,
                  },
                ]}
                onChange={handleCollapseChange}
              />
            ))}
        </div>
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
          {provider === settings.provider ? t("common.button.save") : t("acme.ca.sslprovider.form.submit.button")}
        </Button>
      </Form.Item>
    </Form>
  );
};

const InternalSharedFormEabFields = ({ provider }: { provider: CAProviderType }) => {
  const { t } = useTranslation();

  const accessOptional = caProvidersMap.get(provider)?.accessOptional ?? false;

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
      <div className="flex flex-wrap gap-4 md:flex-nowrap">
        <div className="w-full flex-none md:w-auto md:max-w-160 md:flex-1">
          <Form.Item name="eabKid" dependencies={["eabHmacKey"]} label={t("access.form.shared_acme_eab_kid.label")} rules={[formRule]}>
            <Input allowClear={accessOptional} autoComplete="new-password" placeholder={t("access.form.shared_acme_eab_kid.placeholder")} />
          </Form.Item>
        </div>

        <div className="w-full flex-none md:w-auto md:max-w-160 md:flex-1">
          <Form.Item name="eabHmacKey" dependencies={["eabKid"]} label={t("access.form.shared_acme_eab_hmac_key.label")} rules={[formRule]}>
            <Input.Password allowClear={accessOptional} autoComplete="new-password" placeholder={t("access.form.shared_acme_eab_hmac_key.placeholder")} />
          </Form.Item>
        </div>
      </div>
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
      <div className="md:max-w-160">
        <Form.Item>
          <Tips>
            <span dangerouslySetInnerHTML={{ __html: t("acme.ca.sslprovider.form.letsencryptstaging.guide") }}></span>
          </Tips>
        </Form.Item>
      </div>
    </InternalSharedForm>
  );
};

const InternalFormProviderActalisSSL = () => {
  const { t } = useTranslation();

  return (
    <InternalSharedForm provider={CA_PROVIDERS.ACTALISSSL}>
      <InternalSharedFormEabFields provider={CA_PROVIDERS.ACTALISSSL} />

      <div className="md:max-w-160">
        <Form.Item>
          <Tips>
            <span dangerouslySetInnerHTML={{ __html: t("access.form.actalisssl_eab.guide") }}></span>
          </Tips>
        </Form.Item>
      </div>
    </InternalSharedForm>
  );
};

const InternalFormProviderDigiCert = () => {
  const { t } = useTranslation();

  return (
    <InternalSharedForm provider={CA_PROVIDERS.DIGICERT}>
      <InternalSharedFormEabFields provider={CA_PROVIDERS.DIGICERT} />

      <div className="md:max-w-160">
        <Form.Item>
          <Tips>
            <span dangerouslySetInnerHTML={{ __html: t("access.form.digicert_eab.guide") }}></span>
          </Tips>
        </Form.Item>
      </div>
    </InternalSharedForm>
  );
};

const InternalFormProviderGlobalSignAtlas = () => {
  const { t } = useTranslation();

  return (
    <InternalSharedForm provider={CA_PROVIDERS.GLOBALSIGNATLAS}>
      <InternalSharedFormEabFields provider={CA_PROVIDERS.GLOBALSIGNATLAS} />

      <div className="md:max-w-160">
        <Form.Item>
          <Tips>
            <span dangerouslySetInnerHTML={{ __html: t("access.form.globalsignatlas_eab.guide") }}></span>
          </Tips>
        </Form.Item>
      </div>
    </InternalSharedForm>
  );
};

const InternalFormProviderGoogleTrustServices = () => {
  const { t } = useTranslation();

  return (
    <InternalSharedForm provider={CA_PROVIDERS.GOOGLETRUSTSERVICES}>
      <InternalSharedFormEabFields provider={CA_PROVIDERS.GOOGLETRUSTSERVICES} />

      <div className="md:max-w-160">
        <Form.Item>
          <Tips>
            <span dangerouslySetInnerHTML={{ __html: t("access.form.googletrustservices_eab.guide") }}></span>
          </Tips>
        </Form.Item>
      </div>
    </InternalSharedForm>
  );
};

const InternalFormProviderLiteSSL = () => {
  const { t } = useTranslation();

  return (
    <InternalSharedForm provider={CA_PROVIDERS.LITESSL}>
      <InternalSharedFormEabFields provider={CA_PROVIDERS.LITESSL} />

      <div className="md:max-w-160">
        <Form.Item>
          <Tips>
            <span dangerouslySetInnerHTML={{ __html: t("access.form.litessl_eab.guide") }}></span>
          </Tips>
        </Form.Item>
      </div>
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
      <div className="flex flex-wrap gap-4 md:flex-nowrap">
        <div className="w-full flex-none md:w-auto md:max-w-160 md:flex-1">
          <Form.Item name="validationType" initialValue="dv" label={t("access.form.sectigo_validation_type.label")} rules={[formRule]}>
            <Select
              options={["dv", "ov", "ev"].map((s) => ({
                label: t(`access.form.sectigo_validation_type.option.${s}.label`),
                value: s,
              }))}
              placeholder={t("access.form.sectigo_validation_type.placeholder")}
            />
          </Form.Item>
        </div>
        <div className="w-full flex-none md:w-auto md:max-w-160 md:flex-1"></div>
      </div>

      <InternalSharedFormEabFields provider={CA_PROVIDERS.SECTIGO} />

      <div className="md:max-w-160">
        <Form.Item>
          <Tips>
            <span dangerouslySetInnerHTML={{ __html: t("access.form.sectigo_eab.guide") }}></span>
          </Tips>
        </Form.Item>
      </div>
    </InternalSharedForm>
  );
};

const InternalFormProviderSSLCom = () => {
  const { t } = useTranslation();

  return (
    <InternalSharedForm provider={CA_PROVIDERS.SSLCOM}>
      <InternalSharedFormEabFields provider={CA_PROVIDERS.SSLCOM} />

      <div className="md:max-w-160">
        <Form.Item>
          <Tips>
            <span dangerouslySetInnerHTML={{ __html: t("access.form.sslcom_eab.guide") }}></span>
          </Tips>
        </Form.Item>
      </div>
    </InternalSharedForm>
  );
};

const InternalFormProviderZeroSSL = () => {
  const { t } = useTranslation();

  return (
    <InternalSharedForm provider={CA_PROVIDERS.ZEROSSL}>
      <InternalSharedFormEabFields provider={CA_PROVIDERS.ZEROSSL} />

      <div className="md:max-w-160">
        <Form.Item>
          <Tips>
            <span dangerouslySetInnerHTML={{ __html: t("access.form.zerossl_eab.guide") }}></span>
          </Tips>
        </Form.Item>
      </div>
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
      <div className="flex flex-wrap gap-4 md:flex-nowrap">
        <div className="w-full flex-none md:w-auto md:max-w-160 md:flex-1">
          <Form.Item
            name="endpoint"
            label={t("access.form.acmeca_endpoint.label")}
            rules={[formRule]}
            tooltip={<span dangerouslySetInnerHTML={{ __html: t("access.form.acmeca_endpoint.tooltip") }}></span>}
          >
            <Input placeholder={t("access.form.acmeca_endpoint.placeholder")} />
          </Form.Item>
        </div>
        <div className="w-full flex-none md:w-auto md:max-w-160 md:flex-1"></div>
      </div>

      <div className="flex flex-wrap gap-4 md:flex-nowrap">
        <div className="w-full flex-none md:w-auto md:max-w-160 md:flex-1">
          <Form.Item
            name="eabKid"
            label={t("access.form.acmeca_eab_kid.label")}
            rules={[formRule]}
            tooltip={<span dangerouslySetInnerHTML={{ __html: t("access.form.acmeca_eab_kid.tooltip") }}></span>}
          >
            <Input autoComplete="new-password" placeholder={t("access.form.acmeca_eab_kid.placeholder")} />
          </Form.Item>
        </div>

        <div className="w-full flex-none md:w-auto md:max-w-160 md:flex-1">
          <Form.Item
            name="eabHmacKey"
            label={t("access.form.acmeca_eab_hmac_key.label")}
            rules={[formRule]}
            tooltip={<span dangerouslySetInnerHTML={{ __html: t("access.form.acmeca_eab_hmac_key.tooltip") }}></span>}
          >
            <Input.Password autoComplete="new-password" placeholder={t("access.form.acmeca_eab_hmac_key.placeholder")} />
          </Form.Item>
        </div>
      </div>
    </InternalSharedForm>
  );
};

export default ACMEAuthorities;
