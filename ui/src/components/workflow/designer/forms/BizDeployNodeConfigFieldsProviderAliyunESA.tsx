import { getI18n, useTranslation } from "react-i18next";
import { Form, Input, Switch } from "antd";
import { createSchemaFieldRule } from "antd-zod";
import { z } from "zod";

import HTMLFragment from "@/components/HTMLFragment";

import { useFormNestedFieldsContext } from "./_context";

const BizDeployNodeConfigFieldsProviderAliyunESA = () => {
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
        name={[parentNamePath, "region"]}
        initialValue={initialValues.region}
        label={t("workflow_node.deploy.form.aliyun_esa_region.label")}
        rules={[formRule]}
        tooltip={<HTMLFragment>{t("workflow_node.deploy.form.aliyun_esa_region.tooltip")}</HTMLFragment>}
      >
        <Input placeholder={t("workflow_node.deploy.form.aliyun_esa_region.placeholder")} />
      </Form.Item>

      <Form.Item
        name={[parentNamePath, "siteId"]}
        initialValue={initialValues.siteId}
        label={t("workflow_node.deploy.form.aliyun_esa_site_id.label")}
        rules={[formRule]}
        tooltip={<HTMLFragment>{t("workflow_node.deploy.form.aliyun_esa_site_id.tooltip")}</HTMLFragment>}
      >
        <Input type="number" placeholder={t("workflow_node.deploy.form.aliyun_esa_site_id.placeholder")} />
      </Form.Item>

      <Form.Item
        name={[parentNamePath, "autoPrune"]}
        initialValue={initialValues.autoPrune}
        label={t("workflow_node.deploy.form.aliyun_esa_auto_prune.label")}
        rules={[formRule]}
      >
        <Switch />
      </Form.Item>
    </>
  );
};

const getInitialValues = (): Nullish<z.infer<ReturnType<typeof getSchema>>> => {
  return {
    region: "",
    siteId: "",
    autoPrune: true,
  };
};

const getSchema = ({ i18n = getI18n() }: { i18n?: ReturnType<typeof getI18n> }) => {
  const { t: _ } = i18n;

  return z.object({
    region: z.string().nonempty(),
    siteId: z.union([z.string().nonempty(), z.int().positive()]),
    autoPrune: z.boolean().nullish(),
  });
};

const _default = Object.assign(BizDeployNodeConfigFieldsProviderAliyunESA, {
  getInitialValues,
  getSchema,
});

export default _default;
