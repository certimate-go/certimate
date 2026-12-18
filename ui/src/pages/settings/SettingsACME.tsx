import { createContext, useContext, useState } from "react";
import { useTranslation } from "react-i18next";
import { useMount } from "ahooks";
import { App, Button, Form, Input, Skeleton } from "antd";
import { createSchemaFieldRule } from "antd-zod";
import { produce } from "immer";
import { z } from "zod";

import HTMLFragment from "@/components/HTMLFragment";
import PageSection from "@/components/PageSection";
import Show from "@/components/Show";
import { type SSLProviderSettingsContent } from "@/domain/settings";
import { useAntdForm, useZustandShallowSelector } from "@/hooks";
import { useSSLProviderSettingsStore } from "@/stores/settings";
import { unwrapErrMsg } from "@/utils/error";

const SettingsACME = () => {
  const { t } = useTranslation();

  const { message, notification } = App.useApp();

  const { settings, loading, loadSettings, saveSettings } = useSSLProviderSettingsStore(
    useZustandShallowSelector(["settings", "loading", "loadSettings", "saveSettings"])
  );
  useMount(() => loadSettings());

  const updateContextSettings = async ({ timeout: newTimeout }: SSLProviderSettingsContent) => {
    try {
      await saveSettings({ ...settings, timeout: newTimeout });

      message.success(t("common.text.operation_succeeded"));
    } catch (err) {
      notification.error({ title: t("common.text.request_error"), description: unwrapErrMsg(err) });
    }
  };

  return (
    <InternalSettingsContext.Provider
      value={{
        loading: loading,
        settings: settings!,
        updateSettings: updateContextSettings,
      }}
    >
      <div className="space-y-6 overflow-hidden">
        <SettingsACMEOthers />
      </div>
    </InternalSettingsContext.Provider>
  );
};

const SettingsACMEOthers = () => {
  const { t } = useTranslation();

  const { loading, settings, updateSettings } = useContext(InternalSettingsContext);

  const formSchema = z.object({
    timeout: z.coerce.number().int().positive().or(z.literal("")).nullish(),
  });
  const formRule = createSchemaFieldRule(formSchema);
  const { form: formInst, formProps } = useAntdForm<z.infer<typeof formSchema>>({
    initialValues: { timeout: +settings.timeout! || void 0 },
    onSubmit: async (values) => {
      setFormPending(true);

      try {
        const newSettings = produce(settings, (draft) => {
          draft.timeout = +values.timeout!;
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

  const handleFormChange = () => {
    setFormChanged(true);
  };

  return (
    <PageSection>
      <PageSection.Card title={t("settings.acme.others.title")}>
        <Show when={!loading} fallback={<Skeleton active />}>
          <Form className="md:max-w-160" {...formProps} form={formInst} disabled={formPending} layout="vertical" onValuesChange={handleFormChange}>
            <Form.Item
              name="timeout"
              label={t("settings.acme.others.form.timeout.label")}
              extra={<HTMLFragment>{t("settings.acme.others.form.timeout.help")}</HTMLFragment>}
              rules={[formRule]}
              tooltip={<HTMLFragment>{t("settings.acme.others.form.timeout.tooltip")}</HTMLFragment>}
            >
              <Input
                type="number"
                allowClear
                min={0}
                max={3600}
                placeholder={t("settings.acme.others.form.timeout.placeholder")}
                suffix={t("settings.acme.others.form.timeout.unit")}
              />
            </Form.Item>

            <Form.Item noStyle>
              <Button type="primary" htmlType="submit" disabled={!formChanged} loading={formPending}>
                {t("common.button.save")}
              </Button>
            </Form.Item>
          </Form>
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

export default SettingsACME;
