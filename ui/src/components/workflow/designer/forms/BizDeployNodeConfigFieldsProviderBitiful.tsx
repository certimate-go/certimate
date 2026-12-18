import { getI18n, useTranslation } from "react-i18next";
import { Form, Input } from "antd";
import { createSchemaFieldRule } from "antd-zod";
import { z } from "zod";

import { useFormNestedFieldsContext } from "./_context";

const BizDeployNodeConfigFieldsProviderBitiful = () => {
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
        name={[parentNamePath, "certificateName"]}
        initialValue={initialValues.certificateName}
        label={t("workflow_node.deploy.form.bitiful_certificate_name.label")}
        extra={t("workflow_node.deploy.form.bitiful_certificate_name.help")}
        rules={[formRule]}
        tooltip={<span dangerouslySetInnerHTML={{ __html: t("workflow_node.deploy.form.bitiful_certificate_name.tooltip") }}></span>}
      >
        <Input placeholder={t("workflow_node.deploy.form.bitiful_certificate_name.placeholder")} />
      </Form.Item>
    </>
  );
};

const getInitialValues = (): Nullish<z.infer<ReturnType<typeof getSchema>>> => {
  return {
    certificateName: "",
  };
};

const getSchema = ({ i18n = getI18n() }: { i18n?: ReturnType<typeof getI18n> }) => {
  const { t: _ } = i18n;

  return z.object({
    certificateName: z.string().trim().nonempty(),
  });
};

const _default = Object.assign(BizDeployNodeConfigFieldsProviderBitiful, {
  getInitialValues,
  getSchema,
});

export default _default;
