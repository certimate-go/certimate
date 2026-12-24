import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert, App, Button, Drawer, Form, Input } from "antd";
import { ClientResponseError } from "pocketbase";

import { instantiateWorkflowTemplate } from "@/api/workflowtemplates";
import AccessSelect from "@/components/access/AccessSelect";
import ACMEDns01ProviderSelect from "@/components/provider/ACMEDns01ProviderSelect";
import ACMEHttp01ProviderSelect from "@/components/provider/ACMEHttp01ProviderSelect";
import CAProviderSelect from "@/components/provider/CAProviderSelect";
import DeploymentProviderSelect from "@/components/provider/DeploymentProviderSelect";
import NotificationProviderSelect from "@/components/provider/NotificationProviderSelect";
import PurgeProviderSelect from "@/components/provider/PurgeProviderSelect";
import { schemaReadyRule } from "@/components/provider/schema/useProviderSchema";
import { caProvidersMap } from "@/domain/provider";
import type { WorkflowNode } from "@/domain/workflow";
import { type WorkflowTemplateDraft, type WorkflowTemplateModel, type WorkflowTemplateParam, isProviderField, templateNodes } from "@/domain/workflowTemplate";
import { unwrapErrMsg } from "@/utils/error";

import { FormNestedFieldsContextProvider } from "./designer/forms/_context";
import SchemaConfigFields from "./designer/forms/SchemaConfigFields";
import { getProvider, matchesAccess, nodeCaption, useTemplateSchema, valueKey } from "./designer/forms/templateFields";
import { TemplateValueField } from "./designer/forms/TemplateValueField";
import { validateTemplateValues } from "./validateTemplateValues";

interface Props {
  template: WorkflowTemplateDraft;
  original?: WorkflowTemplateModel;
  onClose: () => void;
  onInstantiated?: (id: string) => void;
}

const providerInput = (node: WorkflowNode, ca: boolean) => {
  if (ca) return <CAProviderSelect showAvailability showSearch />;
  switch (node.type) {
    case "bizApply":
      return node.data.config?.challengeType === "http-01" ? (
        <ACMEHttp01ProviderSelect showAvailability showSearch />
      ) : (
        <ACMEDns01ProviderSelect showAvailability showSearch />
      );
    case "bizNotify":
      return <NotificationProviderSelect showAvailability showSearch />;
    case "bizPurge":
      return <PurgeProviderSelect showAvailability showSearch />;
    default:
      return <DeploymentProviderSelect showAvailability showSearch />;
  }
};

const accessKey = (id: string) => "access_" + id;
const configKey = (id: string) => "config_" + id;

const ProviderField = ({ node, param, ca }: { node: WorkflowNode; param: WorkflowTemplateParam; ca: boolean }) => {
  const { t } = useTranslation();
  const form = Form.useFormInstance();
  const provider = Form.useWatch(valueKey(param.id), form);
  const info = getProvider(node, provider, ca);
  const schema = useTemplateSchema(node, ca ? "" : provider);
  const optional = ca && caProvidersMap.get(provider)?.accessOptional;
  return (
    <>
      <Form.Item
        label={param.title}
        extra={param.description}
        name={valueKey(param.id)}
        rules={[{ required: true }, schemaReadyRule(ca ? undefined : provider, schema, t)]}
      >
        {providerInput(node, ca)}
      </Form.Item>
      {info && !info.builtin && (
        <Form.Item label={t("workflow.template.apply.form.provider_access.label")} name={accessKey(param.id)} rules={[{ required: !optional }]}>
          <AccessSelect allowClear={optional} onFilter={(_, access) => matchesAccess(node, provider, access, ca)} />
        </Form.Item>
      )}
      {!!provider && !ca && (
        <FormNestedFieldsContextProvider key={provider} value={{ parentNamePath: configKey(param.id) }}>
          <SchemaConfigFields envelope={schema} />
        </FormNestedFieldsContextProvider>
      )}
    </>
  );
};

const WorkflowTemplateApplyDrawer = ({ template, original, onClose, onInstantiated }: Props) => {
  const { t } = useTranslation();
  const { message } = App.useApp();
  const [form] = Form.useForm();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const nodes = templateNodes(template.graph);
  const submit = async (values: Record<string, unknown>) => {
    if (!original || busy) return;
    setBusy(true);
    setError("");
    try {
      const params: Record<string, unknown> = {};
      for (const p of template.params) {
        const field = p.bindings[0].field;
        const value = values[valueKey(p.id)];
        params[p.id] = isProviderField(field) ? { provider: value, providerAccessId: values[accessKey(p.id)], providerConfig: values[configKey(p.id)] } : value;
      }
      await validateTemplateValues(template, params);
      const result = await instantiateWorkflowTemplate(original.id, {
        revision: original.revision,
        name: String(values.name).trim(),
        description: String(values.description ?? "").trim(),
        params,
      });
      message.success(t("workflow.template.apply.text.created"));
      onClose();
      onInstantiated?.(result.workflowId);
    } catch (err) {
      setError(err instanceof ClientResponseError && err.status === 409 ? t("workflow.template.apply.revision_conflict.description") : unwrapErrMsg(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Drawer
      open
      size={600}
      onClose={onClose}
      title={original ? t("workflow.template.apply.title", { name: template.name }) : t("preset.workflow.preview.title", { name: template.name })}
      footer={
        original ? (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-foreground-muted">{t("workflow.template.apply.text.footer_notice")}</span>
            <Button type="primary" loading={busy} onClick={() => form.submit()}>
              {t("workflow.template.apply.button.create")}
            </Button>
          </div>
        ) : null
      }
    >
      <Form
        form={form}
        layout="vertical"
        preserve={false}
        onFinish={submit}
        scrollToFirstError
        onValuesChange={(changed) => {
          for (const p of template.params) {
            if (isProviderField(p.bindings[0].field) && valueKey(p.id) in changed) {
              form.setFieldValue(accessKey(p.id), undefined);
              form.setFieldValue(configKey(p.id), undefined);
            }
          }
        }}
      >
        <Form.Item name="name" label={t("workflow.template.apply.form.name.label")} rules={[{ required: true, whitespace: true }]}>
          <Input />
        </Form.Item>
        <Form.Item name="description" label={t("workflow.template.apply.form.description.label")} initialValue={template.description}>
          <Input />
        </Form.Item>
        <div className="grid grid-cols-1 gap-x-4 sm:grid-cols-2">
          {template.params.map((param) => {
            const { nodeId, field } = param.bindings[0];
            const node = nodes.find((n) => n.id === nodeId);
            if (!node) return null;
            const uses = param.bindings
              .map((b) => nodes.find((n) => n.id === b.nodeId))
              .filter((n): n is WorkflowNode => !!n)
              .map((n) => nodeCaption(n, t));
            const display = {
              ...param,
              description: [param.description, uses.length > 1 ? uses.join(" / ") : undefined].filter(Boolean).join(" · ") || undefined,
            };
            return isProviderField(field) ? (
              <div className="col-span-full" key={param.id}>
                <ProviderField node={node} param={display} ca={field === "caProvider"} />
              </div>
            ) : (
              <TemplateValueField key={param.id} node={node} param={display} template={template} />
            );
          })}
        </div>
        {!template.params.length && <Alert showIcon type="info" title={t("workflow.template.apply.text.no_params")} />}
      </Form>
      {error && <Alert showIcon type="error" title={error} />}
    </Drawer>
  );
};

export default WorkflowTemplateApplyDrawer;
