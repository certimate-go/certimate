import { useTranslation } from "react-i18next";
import { Form, type FormInstance, Input } from "antd";
import { createSchemaFieldRule } from "antd-zod";
import { z } from "zod";

import HTMLFragment from "@/components/HTMLFragment";
import AccessProviderSelect from "@/components/provider/AccessProviderSelect";
import SchemaConfigFields from "@/components/provider/schema/SchemaConfigFields";
import { schemaReadyRule, useProviderSchema } from "@/components/provider/schema/useProviderSchema";
import Tips from "@/components/Tips";
import { type AccessModel } from "@/domain/access";
import { ACCESS_USAGES, getAccessProvider } from "@/domain/provider";
import { useAntdForm } from "@/hooks";
import { usePluginCatalogStore } from "@/stores/pluginCatalog";

import { FormNestedFieldsContextProvider } from "./forms/_context";
import { useProviderFilterByUsage } from "./forms/_hooks";
import { webhookBody } from "./forms/webhookBody";
import WebhookPresets from "./forms/WebhookPresets";

export type AccessFormUsages = "dns" | "hosting" | "dns-hosting" | "ca" | "notification";

export interface AccessFormProps {
  className?: string;
  style?: React.CSSProperties;
  disabled?: boolean;
  initialValues?: Nullish<MaybeModelRecord<AccessModel>>;
  form: FormInstance;
  fresh: boolean;
  usage?: AccessFormUsages;
  onFormValuesChange?: (changedValues: Nullish<MaybeModelRecord<AccessModel>>, values: Nullish<MaybeModelRecord<AccessModel>>) => void;
}

const AccessForm = ({ className, style, disabled, initialValues, fresh, usage, onFormValuesChange, ...props }: AccessFormProps) => {
  const { t } = useTranslation();

  const providerFilter = useProviderFilterByUsage(usage);

  const formSchema = z.object({
    name: z.string().nonempty().max(64),
    provider: z.string().nonempty(),
    config: z.any(),
    reserve: z.string().nullish(),
  });
  const formRule = createSchemaFieldRule(formSchema);
  const { form: formInst, formProps } = useAntdForm<z.infer<typeof formSchema>>({
    form: props.form,
    name: "accessForm",
    initialValues: initialValues,
  });

  const fieldProvider = Form.useWatch<string>("provider", { form: formInst, preserve: true });
  const availableProvider = usePluginCatalogStore(() => (fieldProvider ? getAccessProvider(fieldProvider) : undefined));
  const provider = availableProvider?.type === fieldProvider ? availableProvider : undefined;
  const savedAlias = !fresh && fieldProvider === initialValues?.provider && availableProvider != null;
  const pluginMissing = fieldProvider && !provider && !savedAlias;

  const schema = useProviderSchema(availableProvider?.type, "access");
  const webhookUsage = usage === "notification" ? "notification" : usage === "hosting" || usage === "dns-hosting" ? "deployment" : "none";

  return (
    <Form
      className={className}
      style={style}
      {...formProps}
      clearOnDestroy={true}
      disabled={disabled}
      form={formInst}
      layout="vertical"
      preserve={false}
      scrollToFirstError
      onValuesChange={onFormValuesChange}
    >
      <Form.Item name="name" label={t("access.form.name.label")} rules={[formRule]}>
        <Input placeholder={t("access.form.name.placeholder")} />
      </Form.Item>

      <Form.Item
        name="provider"
        label={t("access.form.provider.label")}
        extra={usage === "dns-hosting" ? <HTMLFragment>{t("access.form.provider.help")}</HTMLFragment> : null}
        rules={[
          formRule,
          schemaReadyRule(availableProvider?.type, schema, t),
          {
            validator: async () => {
              if (pluginMissing) {
                throw new Error(t("plugin.market.status.not_installed"));
              }
            },
          },
        ]}
      >
        <AccessProviderSelect
          disabled={!fresh}
          placeholder={t("access.form.provider.placeholder")}
          showOptionTags={
            usage == null || (usage === "dns-hosting" ? { ["builtin"]: true, [ACCESS_USAGES.DNS]: true, [ACCESS_USAGES.HOSTING]: true } : { ["builtin"]: true })
          }
          showSearch={!disabled}
          onFilter={providerFilter}
        />
      </Form.Item>

      <FormNestedFieldsContextProvider value={{ parentNamePath: "config" }}>
        {availableProvider && (
          <SchemaConfigFields
            key={availableProvider.type}
            envelope={schema}
            widgets={{
              webhookBody: {
                hidden: webhookUsage === "none",
                initialValue: webhookBody(webhookUsage),
                actions: () => !disabled && <WebhookPresets usage={webhookUsage} />,
                guide: (
                  <Tips>
                    <HTMLFragment>{t("access.form.webhook_data.guide_for_" + webhookUsage)}</HTMLFragment>
                  </Tips>
                ),
              },
            }}
          />
        )}
      </FormNestedFieldsContextProvider>
    </Form>
  );
};

export { useProviderFilterByUsage };

export default AccessForm;
