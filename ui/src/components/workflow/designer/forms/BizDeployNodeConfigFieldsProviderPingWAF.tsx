import {getI18n, useTranslation} from "react-i18next";
import {Form, Select, Switch} from "antd";
import {createSchemaFieldRule} from "antd-zod";
import { z } from "zod";

import MultipleSplitValueInput from "@/components/MultipleSplitValueInput.tsx";
import Show from "@/components/Show";

import { useFormNestedFieldsContext } from "./_context";

const MULTIPLE_INPUT_SEPARATOR = ";";

const DEPLOY_TARGET_AUTO_MATCH = "auto_match" as const;
const DEPLOY_TARGET_CERTIFICATE = "certificate" as const;

const BizDeployNodeConfigFieldsProviderPingWAF = () => {
  const {i18n, t} = useTranslation();

  const {parentNamePath} = useFormNestedFieldsContext();
  const formSchema = z.object({
    [parentNamePath]: getSchema({i18n}),
  });
  const formRule = createSchemaFieldRule(formSchema);
  const formInst = Form.useFormInstance();
  const initialValues = getInitialValues();

  const fieldResourceType = Form.useWatch([parentNamePath, "deployTarget"], formInst);

  return (
    <>
      <Form.Item
        name={[parentNamePath, "deployTarget"]}
        initialValue={initialValues.deployTarget}
        label={t("workflow_node.deploy.form.shared_deploy_target.label")}
        rules={[formRule]}
      >
        <Select
          options={[DEPLOY_TARGET_AUTO_MATCH, DEPLOY_TARGET_CERTIFICATE].map((s) => ({
            value: s,
            label: t(`workflow_node.deploy.form.pingwaf_deploy_target.option.${s}.label`),
          }))}
          placeholder={t("workflow_node.deploy.form.shared_deploy_target.placeholder")}
        />
      </Form.Item>

      <Show when={fieldResourceType === DEPLOY_TARGET_AUTO_MATCH}>
        <Form.Item
          name={[parentNamePath, "autoCreateWhenNotMatch"]}
          initialValue={initialValues.autoCreateWhenNotMatch}
          label={t("workflow_node.deploy.form.pingwaf_auto_create.label")}
          rules={[formRule]}
          tooltip={<span dangerouslySetInnerHTML={{ __html: t("workflow_node.deploy.form.pingwaf_auto_create.tooltip") }}></span>}
        >
          <Switch />
        </Form.Item>
      </Show>

      <Show when={fieldResourceType === DEPLOY_TARGET_CERTIFICATE}>
        <Form.Item
          name={[parentNamePath, "certificateIds"]}
          initialValue={initialValues.certificateIds}
          label={t("workflow_node.deploy.form.pingwaf_certificate_ids.label")}
          extra={t("workflow_node.deploy.form.pingwaf_certificate_ids.help")}
          rules={[formRule]}
          tooltip={<span dangerouslySetInnerHTML={{ __html: t("workflow_node.deploy.form.pingwaf_certificate_ids.tooltip") }}></span>}
        >
          <MultipleSplitValueInput
            modalTitle={t("workflow_node.deploy.form.pingwaf_certificate_ids.multiple_input_modal.title")}
            placeholder={t("workflow_node.deploy.form.pingwaf_certificate_ids.placeholder")}
            placeholderInModal={t("workflow_node.deploy.form.pingwaf_certificate_ids.multiple_input_modal.placeholder")}
            separator={MULTIPLE_INPUT_SEPARATOR}
            splitOptions={{ removeEmpty: true, trimSpace: true }}
          />
        </Form.Item>
      </Show>
    </>
  );
};

const getInitialValues = (): Nullish<z.infer<ReturnType<typeof getSchema>>> => {
  return {
    deployTarget: DEPLOY_TARGET_AUTO_MATCH,
    autoCreateWhenNotMatch: true,
    certificateIds: "",
  };
};

const getSchema = ({ i18n = getI18n() }: { i18n?: ReturnType<typeof getI18n> }) => {
  const { t: _ } = i18n;

  return z
    .object({
      deployTarget: z.enum([DEPLOY_TARGET_AUTO_MATCH, DEPLOY_TARGET_CERTIFICATE]),
      autoCreateWhenNotMatch: z.boolean().default(true),
      certificateIds: z.string().nullish(),
    })
    .superRefine((values, ctx) => {
      switch (values.deployTarget) {
        case DEPLOY_TARGET_CERTIFICATE:
          {
            const scCertIds = z
              .string()
              .nonempty()
              .refine((v) => {
                return v.split(MULTIPLE_INPUT_SEPARATOR).every((s) => !!s.trim());
              });
            const spCertIds = scCertIds.safeParse(values.certificateIds);
            if (!spCertIds.success) {
              ctx.addIssue({
                code: "custom",
                message: z.treeifyError(spCertIds.error).errors.join(),
                path: ["certificateIds"],
              });
            }
          }
          break;
      }
    });
};

const _default = Object.assign(BizDeployNodeConfigFieldsProviderPingWAF, {
  getInitialValues,
  getSchema,
});

export default _default;
