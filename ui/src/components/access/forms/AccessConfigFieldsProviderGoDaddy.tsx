import { getI18n, useTranslation } from "react-i18next";
import { Form, Input, Radio } from "antd";
import { createSchemaFieldRule } from "antd-zod";
import { z } from "zod";

import Show from "@/components/Show";

import { useFormNestedFieldsContext } from "./_context";

const AUTH_METHOD_APIKEY = "apikey" as const;
const AUTH_METHOD_PAT = "pat" as const;

const AccessConfigFormFieldsProviderGoDaddy = () => {
  const { i18n, t } = useTranslation();

  const { parentNamePath } = useFormNestedFieldsContext();
  const formSchema = z.object({
    [parentNamePath]: getSchema({ i18n }),
  });
  const formRule = createSchemaFieldRule(formSchema);
  const formInst = Form.useFormInstance();
  const initialValues = getInitialValues();

  const fieldAuthMethod = Form.useWatch<string>([parentNamePath, "authMethod"], formInst);

  return (
    <>
      <Form.Item
        name={[parentNamePath, "authMethod"]}
        initialValue={initialValues.authMethod}
        label={t("access.form.godaddy_auth_method.label")}
        rules={[formRule]}
      >
        <Radio.Group block>
          <Radio.Button value={AUTH_METHOD_APIKEY}>{t("access.form.godaddy_auth_method.option.apikey.label")}</Radio.Button>
          <Radio.Button value={AUTH_METHOD_PAT}>{t("access.form.godaddy_auth_method.option.pat.label")}</Radio.Button>
        </Radio.Group>
      </Form.Item>

      <Show when={fieldAuthMethod === AUTH_METHOD_APIKEY}>
        <Form.Item
          name={[parentNamePath, "apiKey"]}
          initialValue={initialValues.apiKey}
          label={t("access.form.godaddy_api_key.label")}
          rules={[formRule]}
          tooltip={<span dangerouslySetInnerHTML={{ __html: t("access.form.godaddy_api_key.tooltip") }}></span>}
        >
          <Input autoComplete="new-password" placeholder={t("access.form.godaddy_api_key.placeholder")} />
        </Form.Item>

        <Form.Item
          name={[parentNamePath, "apiSecret"]}
          initialValue={initialValues.apiSecret}
          label={t("access.form.godaddy_api_secret.label")}
          rules={[formRule]}
          tooltip={<span dangerouslySetInnerHTML={{ __html: t("access.form.godaddy_api_secret.tooltip") }}></span>}
        >
          <Input.Password autoComplete="new-password" placeholder={t("access.form.godaddy_api_secret.placeholder")} />
        </Form.Item>
      </Show>

      <Show when={fieldAuthMethod === AUTH_METHOD_PAT}>
        <Form.Item
          name={[parentNamePath, "personalAccessToken"]}
          initialValue={initialValues.personalAccessToken}
          label={t("access.form.godaddy_personal_access_token.label")}
          rules={[formRule]}
          tooltip={<span dangerouslySetInnerHTML={{ __html: t("access.form.godaddy_personal_access_token.tooltip") }}></span>}
        >
          <Input.Password autoComplete="new-password" placeholder={t("access.form.godaddy_personal_access_token.placeholder")} />
        </Form.Item>
      </Show>
    </>
  );
};

const getInitialValues = (): Nullish<z.infer<ReturnType<typeof getSchema>>> => {
  return {
    authMethod: AUTH_METHOD_PAT,
    personalAccessToken: "",
  };
};

const getSchema = ({ i18n = getI18n() }: { i18n: ReturnType<typeof getI18n> }) => {
  const { t: _ } = i18n;

  return z
    .object({
      authMethod: z.enum([AUTH_METHOD_APIKEY, AUTH_METHOD_PAT]),
      apiKey: z.string().nullish(),
      apiSecret: z.string().nullish(),
      personalAccessToken: z.string().nullish(),
    })
    .superRefine((values, ctx) => {
      switch (values.authMethod) {
        case AUTH_METHOD_APIKEY:
          {
            const scApiKey = z.string().nonempty();
            const spApiKey = scApiKey.safeParse(values.apiKey);
            if (!spApiKey.success) {
              ctx.addIssue({
                code: "custom",
                message: z.treeifyError(spApiKey.error).errors.join(),
                path: ["apiKey"],
              });
            }

            const scApiSecret = z.string().nonempty();
            const spApiSecret = scApiSecret.safeParse(values.apiSecret);
            if (!spApiSecret.success) {
              ctx.addIssue({
                code: "custom",
                message: z.treeifyError(spApiSecret.error).errors.join(),
                path: ["apiSecret"],
              });
            }
          }
          break;

        case AUTH_METHOD_PAT:
          {
            const scPersonalAccessToken = z.string().nonempty();
            const spPersonalAccessToken = scPersonalAccessToken.safeParse(values.personalAccessToken);
            if (!spPersonalAccessToken.success) {
              ctx.addIssue({
                code: "custom",
                message: z.treeifyError(spPersonalAccessToken.error).errors.join(),
                path: ["personalAccessToken"],
              });
            }
          }
          break;
      }
    });
};

const _default = Object.assign(AccessConfigFormFieldsProviderGoDaddy, {
  getInitialValues,
  getSchema,
});

export default _default;
