import { getI18n, useTranslation } from "react-i18next";
import { Form, Input, Switch } from "antd";
import { createSchemaFieldRule } from "antd-zod";
import { z } from "zod";

import HTMLFragment from "@/components/HTMLFragment";

import { useFormNestedFieldsContext } from "./_context";

const BizApplyNodeConfigFieldsProviderSSH = () => {
  const { i18n, t } = useTranslation();

  const { parentNamePath } = useFormNestedFieldsContext();
  const formSchema = z.object({
    [parentNamePath]: getSchema({ i18n }),
  });
  const formRule = createSchemaFieldRule(formSchema);
  const initialValues = getInitialValues();

  return (
    <>
      <Form.Item
        name={[parentNamePath, "webRootPath"]}
        initialValue={initialValues.webRootPath}
        label={t("workflow_node.apply.form.ssh_webroot_path.label")}
        rules={[formRule]}
        tooltip={<HTMLFragment>{t("workflow_node.apply.form.ssh_webroot_path.tooltip")}</HTMLFragment>}
      >
        <Input placeholder={t("workflow_node.apply.form.ssh_webroot_path.placeholder")} />
      </Form.Item>

      <Form.Item
        name={[parentNamePath, "useSCP"]}
        initialValue={initialValues.useSCP}
        label={t("workflow_node.apply.form.ssh_use_scp.label")}
        rules={[formRule]}
        tooltip={<HTMLFragment>{t("workflow_node.apply.form.ssh_use_scp.tooltip")}</HTMLFragment>}
      >
        <Switch />
      </Form.Item>
    </>
  );
};

const getInitialValues = (): Nullish<z.infer<ReturnType<typeof getSchema>>> => {
  return {
    webRootPath: "/var/www/html/",
  };
};

const getSchema = ({ i18n = getI18n() }: { i18n?: ReturnType<typeof getI18n> }) => {
  const { t } = i18n;

  return z.object({
    webRootPath: z
      .string()
      .nonempty()
      .refine((v) => !!v && (v.endsWith("/") || v.endsWith("\\")), t("workflow_node.apply.form.ssh_webroot_path.placeholder")),
    useSCP: z.boolean().nullish(),
  });
};

const _default = Object.assign(BizApplyNodeConfigFieldsProviderSSH, {
  getInitialValues,
  getSchema,
});

export default _default;
