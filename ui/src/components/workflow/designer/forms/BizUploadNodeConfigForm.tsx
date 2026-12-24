import { getI18n, useTranslation } from "react-i18next";
import { type FlowNodeEntity } from "@flowgram.ai/fixed-layout-editor";
import { type AnchorProps, Checkbox, Form, type FormInstance, Input, Radio } from "antd";
import { createSchemaFieldRule } from "antd-zod";
import { z } from "zod";

import FileTextArea from "@/components/FileTextArea";
import HTMLFragment from "@/components/HTMLFragment";
import Show from "@/components/Show";
import Tips from "@/components/Tips";
import { type WorkflowNodeConfigForBizUpload, defaultNodeConfigForBizUpload } from "@/domain/workflow";
import { useAntdForm } from "@/hooks";
import { getCertificateSubjectAltNames as getX509SubjectAltNames, validatePEMCertificate, validatePEMPrivateKey } from "@/utils/x509";

import { NodeFormContextProvider } from "./_context";
import TemplateFormItem from "./TemplateFormItem";
import { NodeType } from "../nodes/typings";

export interface BizUploadNodeConfigFormProps {
  form: FormInstance;
  node: FlowNodeEntity;
}

const UPLOAD_SOURCE_FORM = "form" as const;
const UPLOAD_SOURCE_LOCAL = "local" as const;
const UPLOAD_SOURCE_URL = "url" as const;

const BizUploadNodeConfigForm = ({ node, ...props }: BizUploadNodeConfigFormProps) => {
  if (node.flowNodeType !== NodeType.BizUpload) {
    console.warn(`[certimate] current workflow node type is not: ${NodeType.BizUpload}`);
  }

  const { i18n, t } = useTranslation();

  const initialValues = node.form?.getValueIn("config") as WorkflowNodeConfigForBizUpload | undefined;

  const formSchema = getSchema({ i18n });
  const formRule = createSchemaFieldRule(formSchema);
  const { form: formInst, formProps } = useAntdForm<z.infer<typeof formSchema>>({
    form: props.form,
    name: "workflowNodeBizUploadConfigForm",
    initialValues: initialValues ?? getInitialValues(),
  });

  const fieldSource = Form.useWatch("source", { form: formInst, preserve: true });
  const fieldCertificate = Form.useWatch("certificate", { form: formInst, preserve: true });
  const fieldPrivateKey = Form.useWatch("privateKey", { form: formInst, preserve: true });
  const fieldName = (() => {
    if (!fieldSource || fieldSource === UPLOAD_SOURCE_FORM) {
      return fieldCertificate ? getX509SubjectAltNames(fieldCertificate).join(";") : void 0;
    }
    return void 0;
  })();

  const getSkipTlsVerifyProps = (value?: boolean) => ({
    checked: value ?? initialValues?.source === UPLOAD_SOURCE_URL,
  });

  const handleSourceChange = (value: string) => {
    if (value === initialValues?.source) {
      formInst.resetFields(["certificate", "privateKey"]);
    } else {
      setTimeout(() => {
        formInst.setFieldValue("certificate", "");
        formInst.setFieldValue("privateKey", "");
      }, 0);
    }
  };

  return (
    <NodeFormContextProvider value={{ node }}>
      <Form {...formProps} clearOnDestroy={true} form={formInst} layout="vertical" preserve={false} scrollToFirstError>
        <div id="parameters" data-anchor="parameters">
          <Form.Item name="source" label={t("workflow_node.upload.form.source.label")} rules={[formRule]}>
            <Radio.Group block onChange={(e) => handleSourceChange(e.target.value)}>
              <Radio.Button value={UPLOAD_SOURCE_FORM}>{t("workflow_node.upload.form.source.option.form.label")}</Radio.Button>
              <Radio.Button value={UPLOAD_SOURCE_LOCAL}>{t("workflow_node.upload.form.source.option.local.label")}</Radio.Button>
              <Radio.Button value={UPLOAD_SOURCE_URL}>{t("workflow_node.upload.form.source.option.url.label")}</Radio.Button>
            </Radio.Group>
          </Form.Item>

          <Show when={fieldSource === UPLOAD_SOURCE_FORM}>
            <Form.Item label={t("workflow_node.upload.form.name.label")}>
              <Input placeholder={t("workflow_node.upload.form.name.placeholder")} readOnly value={fieldName} variant="filled" />
            </Form.Item>

            <TemplateFormItem name="certificate" label={t("workflow_node.upload.form.certificate_pem.label")} rules={[formRule]}>
              <FileTextArea autoSize={{ minRows: 3, maxRows: 10 }} placeholder={t("workflow_node.upload.form.certificate_pem.placeholder")} />
            </TemplateFormItem>

            <TemplateFormItem name="privateKey" label={t("workflow_node.upload.form.private_key_pem.label")} rules={[formRule]}>
              <FileTextArea autoSize={{ minRows: 3, maxRows: 10 }} placeholder={t("workflow_node.upload.form.private_key_pem.placeholder")} />
            </TemplateFormItem>
          </Show>

          <Show when={fieldSource === UPLOAD_SOURCE_LOCAL}>
            <Form.Item>
              <Tips>
                <HTMLFragment>{t("workflow_node.upload.form.guide")}</HTMLFragment>
              </Tips>
            </Form.Item>

            <TemplateFormItem name="certificate" label={t("workflow_node.upload.form.certificate_path.label")} rules={[formRule]}>
              <Input placeholder={t("workflow_node.upload.form.certificate_path.placeholder")} />
            </TemplateFormItem>

            <TemplateFormItem name="privateKey" label={t("workflow_node.upload.form.private_key_path.label")} rules={[formRule]}>
              <Input placeholder={t("workflow_node.upload.form.private_key_path.placeholder")} />
            </TemplateFormItem>
          </Show>

          <Show when={fieldSource === UPLOAD_SOURCE_URL}>
            <Form.Item>
              <Tips>
                <HTMLFragment>{t("workflow_node.upload.form.guide")}</HTMLFragment>
              </Tips>
            </Form.Item>

            <TemplateFormItem name="certificate" label={t("workflow_node.upload.form.certificate_url.label")} rules={[formRule]}>
              <Input
                placeholder={t("workflow_node.upload.form.certificate_url.placeholder")}
                onChange={() => formInst.setFieldValue("certificateUrlSkipTlsVerify", false)}
              />
            </TemplateFormItem>

            <TemplateFormItem
              parameterTitle={t("workflow_node.upload.form.certificate_url.skip_tls_verify")}
              name="certificateUrlSkipTlsVerify"
              valuePropName="checked"
              getValueProps={getSkipTlsVerifyProps}
              hidden={!/^https:\/\//i.test(fieldCertificate ?? "")}
            >
              <Checkbox>{t("workflow_node.upload.form.certificate_url.skip_tls_verify")}</Checkbox>
            </TemplateFormItem>

            <TemplateFormItem name="privateKey" label={t("workflow_node.upload.form.private_key_url.label")} rules={[formRule]}>
              <Input
                placeholder={t("workflow_node.upload.form.private_key_url.placeholder")}
                onChange={() => formInst.setFieldValue("privateKeyUrlSkipTlsVerify", false)}
              />
            </TemplateFormItem>

            <TemplateFormItem
              parameterTitle={t("workflow_node.upload.form.private_key_url.skip_tls_verify")}
              name="privateKeyUrlSkipTlsVerify"
              valuePropName="checked"
              getValueProps={getSkipTlsVerifyProps}
              hidden={!/^https:\/\//i.test(fieldPrivateKey ?? "")}
            >
              <Checkbox>{t("workflow_node.upload.form.private_key_url.skip_tls_verify")}</Checkbox>
            </TemplateFormItem>
          </Show>
        </div>
      </Form>
    </NodeFormContextProvider>
  );
};

const getAnchorItems = ({ i18n = getI18n() }: { i18n?: ReturnType<typeof getI18n> }): Required<AnchorProps>["items"] => {
  const { t } = i18n;

  return ["parameters"].map((key) => ({
    key: key,
    title: t(`workflow_node.upload.form_anchor.${key}.tab`),
    href: "#" + key,
  }));
};

const getInitialValues = (): Nullish<z.infer<ReturnType<typeof getSchema>>> => {
  return {
    source: UPLOAD_SOURCE_FORM,
    certificate: "",
    privateKey: "",
    ...(defaultNodeConfigForBizUpload() as Nullish<z.infer<ReturnType<typeof getSchema>>>),
  };
};

const getSchema = ({ i18n = getI18n() }: { i18n?: ReturnType<typeof getI18n> }) => {
  const { t } = i18n;

  return z
    .object({
      source: z.enum([UPLOAD_SOURCE_FORM, UPLOAD_SOURCE_LOCAL, UPLOAD_SOURCE_URL]).default(UPLOAD_SOURCE_FORM),
      name: z.string().nullish(),
      certificate: z.string().nonempty(),
      privateKey: z.string().nonempty(),
      certificateUrlSkipTlsVerify: z.boolean().optional(),
      privateKeyUrlSkipTlsVerify: z.boolean().optional(),
    })
    .superRefine((values, ctx) => {
      switch (values.source) {
        case UPLOAD_SOURCE_FORM:
          {
            const scCertificate = z.string().refine((v) => validatePEMCertificate(v), t("workflow_node.upload.form.certificate_pem.errmsg.invalid"));
            const spCertificate = scCertificate.safeParse(values.certificate);
            if (!spCertificate.success) {
              ctx.addIssue({
                code: "custom",
                message: z.treeifyError(spCertificate.error).errors.join(),
                path: ["certificate"],
              });
            }

            const scPrivateKey = z.string().refine((v) => validatePEMPrivateKey(v), t("workflow_node.upload.form.private_key_pem.errmsg.invalid"));
            const spPrivateKey = scPrivateKey.safeParse(values.privateKey);
            if (!spPrivateKey.success) {
              ctx.addIssue({
                code: "custom",
                message: z.treeifyError(spPrivateKey.error).errors.join(),
                path: ["privateKey"],
              });
            }
          }
          break;

        case UPLOAD_SOURCE_LOCAL:
          {
            const scCertificate = z.string().nonempty();
            const spCertificate = scCertificate.safeParse(values.certificate);
            if (!spCertificate.success) {
              ctx.addIssue({
                code: "custom",
                message: z.treeifyError(spCertificate.error).errors.join(),
                path: ["certificate"],
              });
            }

            const scPrivateKey = z.string().nonempty();
            const spPrivateKey = scPrivateKey.safeParse(values.privateKey);
            if (!spPrivateKey.success) {
              ctx.addIssue({
                code: "custom",
                message: z.treeifyError(spPrivateKey.error).errors.join(),
                path: ["privateKey"],
              });
            }
          }
          break;

        case UPLOAD_SOURCE_URL:
          {
            const scCertificate = z.url({ protocol: z.core.regexes.httpProtocol });
            const spCertificate = scCertificate.safeParse(values.certificate);
            if (!spCertificate.success) {
              ctx.addIssue({
                code: "custom",
                message: z.treeifyError(spCertificate.error).errors.join(),
                path: ["certificate"],
              });
            }

            const scPrivateKey = z.url({ protocol: z.core.regexes.httpProtocol });
            const spPrivateKey = scPrivateKey.safeParse(values.privateKey);
            if (!spPrivateKey.success) {
              ctx.addIssue({
                code: "custom",
                message: z.treeifyError(spPrivateKey.error).errors.join(),
                path: ["privateKey"],
              });
            }
          }
          break;
      }
    });
};

const _default = Object.assign(BizUploadNodeConfigForm, {
  getAnchorItems,
  getSchema,
});

export default _default;
