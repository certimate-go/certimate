import { getI18n, useTranslation } from "react-i18next";
import { Form, Input } from "antd";
import { createSchemaFieldRule } from "antd-zod";
import { z } from "zod";

import HTMLFragment from "@/components/HTMLFragment";

import { useFormNestedFieldsContext } from "./_context";

const BizDeployNodeConfigFieldsProviderTencentCloudSSL = () => {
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
        name={[parentNamePath, "endpoint"]}
        initialValue={initialValues.endpoint}
        label={t("workflow_node.deploy.form.tencentcloud_ssl_endpoint.label")}
        rules={[formRule]}
        tooltip={<HTMLFragment>{t("workflow_node.deploy.form.tencentcloud_ssl_endpoint.tooltip")}</HTMLFragment>}
      >
        <Input allowClear placeholder={t("workflow_node.deploy.form.tencentcloud_ssl_endpoint.placeholder")} />
      </Form.Item>
    </>
  );
};

const getInitialValues = (): Nullish<z.infer<ReturnType<typeof getSchema>>> => {
  return {};
};

const getSchema = ({ i18n = getI18n() }: { i18n?: ReturnType<typeof getI18n> }) => {
  const { t: _ } = i18n;

  return z.object({
    endpoint: z.string().nullish(),
  });
};

const _default = Object.assign(BizDeployNodeConfigFieldsProviderTencentCloudSSL, {
  getInitialValues,
  getSchema,
});

export default _default;
