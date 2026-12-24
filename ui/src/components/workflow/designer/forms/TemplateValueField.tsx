import { useTranslation } from "react-i18next";
import { Alert, Form, Input, Spin } from "antd";

import AccessSelect from "@/components/access/AccessSelect";
import MultipleSplitValueInput from "@/components/MultipleSplitValueInput";
import { renderControl } from "@/components/provider/schema/renderControl";
import { isColumnVisible } from "@/components/provider/schema/schemaValueTypes";
import type { WorkflowNode } from "@/domain/workflow";
import { type WorkflowTemplateDraft, type WorkflowTemplateParam, bindingsFor } from "@/domain/workflowTemplate";

import { fieldControl, isSecret, matchesAccess, useTemplateSchema, valueKey } from "./templateFields";
export function TemplateValueField({ node, param, template }: { node: WorkflowNode; param: WorkflowTemplateParam; template?: WorkflowTemplateDraft }) {
  const { t } = useTranslation();
  const form = Form.useFormInstance();
  const field = param.bindings[0].field;
  const config = node.data.config ?? {};
  const ca = field === "caProviderAccessId";
  const provider = String(config[ca ? "caProvider" : "provider"] ?? "");
  const nested = field.startsWith("providerConfig.");
  const schema = useTemplateSchema(node, nested ? provider : "");
  const column = fieldControl(field, schema);
  const values = Form.useWatch([], form) ?? {};
  const opts = { ...(config.providerConfig as Record<string, unknown>) };
  for (const b of bindingsFor(template?.params ?? [], node.id)) {
    if (b.field.startsWith("providerConfig.")) opts[b.field.split(".")[1]] = values[valueKey(b.param.id)] ?? b.param.defaultValue;
  }
  if (nested && schema === undefined) return <Spin />;
  if (!column) return <Alert type="error" title={t("common.text.nodata_failed")} description={param.title} />;
  if (!template && isSecret(field, column)) return null;
  if (template && nested && param.bindings.length === 1) {
    if (!isColumnVisible(column, (key) => opts[key] ?? schema?.schema.columns.find((c) => c.name === key)?.default)) return null;
  }
  const control = () => {
    switch (field) {
      case "providerAccessId":
      case "caProviderAccessId":
        return <AccessSelect allowClear={!template || !param.required} onFilter={(_, access) => matchesAccess(node, provider, access, ca)} />;
      case "domains":
      case "nameservers":
      case "ipaddrs":
        return (
          <MultipleSplitValueInput
            separator=";"
            modalTitle={param.title}
            placeholder={field === "domains" ? t("workflow.template.apply.form.domains.placeholder") : undefined}
            splitOptions={{ removeEmpty: true, trimSpace: true }}
          />
        );
      case "message":
      case "certificate":
      case "keyContent":
      case "privateKey":
        return <Input.TextArea autoSize={{ minRows: 3, maxRows: 12 }} />;
      default:
        return renderControl(column, t);
    }
  };
  return (
    <Form.Item
      className={
        ["message", "certificate", "keyContent", "privateKey"].includes(field) || ["code", "fileText", "textarea"].includes(column.valueType)
          ? "col-span-full"
          : undefined
      }
      name={template ? valueKey(param.id) : "defaultValue"}
      label={template ? param.title : t("workflow.template.editor.default_value")}
      extra={template ? param.description : undefined}
      initialValue={template ? (param.defaultValue ?? (column.valueType === "switch" ? false : undefined)) : undefined}
      rules={[{ required: !!template && param.required, message: t("workflow.template.apply.errmsg.required") }]}
    >
      {control()}
    </Form.Item>
  );
}
