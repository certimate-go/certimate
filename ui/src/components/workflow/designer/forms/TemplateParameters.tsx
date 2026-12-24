import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useClientContext } from "@flowgram.ai/fixed-layout-editor";
import { IconArrowDown, IconArrowUp, IconEdit, IconLink, IconPlus } from "@tabler/icons-react";
import { App, Button, Checkbox, Drawer, Empty, Form, type FormInstance, Input, Modal } from "antd";

import { type WorkflowGraph, type WorkflowNode, newNodeId } from "@/domain/workflow";
import {
  type WorkflowTemplateParam,
  bindField,
  bindingsFor,
  coversField,
  isProviderField,
  moveParameter,
  templateNodes,
  unbindField,
} from "@/domain/workflowTemplate";

import { type TemplateContextType, type TemplateField, TemplateFieldContext } from "./_context";
import { canShare, nodeCaption } from "./templateFields";
import { TemplateValueField } from "./TemplateValueField";

type Param = WorkflowTemplateParam;

function Settings({
  param,
  node,
  save,
  close,
  fixed,
  split,
}: {
  param: Param;
  node: WorkflowNode;
  save: (p: Param) => void;
  close: () => void;
  fixed?: () => void;
  split?: () => void;
}) {
  const { t } = useTranslation();
  const [form] = Form.useForm();
  const provider = isProviderField(param.bindings[0].field);
  return (
    <Modal
      open
      title={t("workflow.template.editor.settings")}
      onCancel={close}
      onOk={() => form.submit()}
      okText={t("common.button.confirm")}
      footer={(_, { OkBtn, CancelBtn }) => (
        <div className="flex flex-wrap items-center gap-2">
          {fixed && (
            <Button type="text" onClick={fixed}>
              {t("workflow.template.editor.fixed")}
            </Button>
          )}
          {split && (
            <Button type="text" onClick={split}>
              {t("workflow.template.editor.split")}
            </Button>
          )}
          <span className="flex-1" />
          <CancelBtn />
          <OkBtn />
        </div>
      )}
    >
      <Form
        form={form}
        layout="vertical"
        initialValues={param}
        onFinish={(values) => {
          save({
            ...param,
            title: values.title.trim(),
            description: values.description?.trim(),
            required: provider || values.required,
            defaultValue: values.defaultValue === "" ? undefined : values.defaultValue,
          });
          close();
        }}
      >
        <Form.Item
          label={t("workflow.template.editor.parameter_name")}
          name="title"
          rules={[{ required: true, whitespace: true, message: t("workflow.template.editor.title") }]}
        >
          <Input />
        </Form.Item>
        <Form.Item label={t("workflow.template.editor.description")} name="description">
          <Input />
        </Form.Item>
        {!provider && <TemplateValueField node={node} param={param} />}
        <Form.Item name="required" valuePropName="checked" className="mb-1">
          <Checkbox disabled={provider}>{t("workflow.template.editor.required")}</Checkbox>
        </Form.Item>
        {param.bindings.length > 1 && (
          <div className="text-xs text-foreground-muted">{t("workflow.template.editor.shared_hint", { count: param.bindings.length })}</div>
        )}
      </Form>
    </Modal>
  );
}

type EditorProps = TemplateContextType & { node: WorkflowNode; form: FormInstance; register: (field: string) => () => void; children: React.ReactNode };
type Selection = TemplateField & { target: WorkflowNode; other: Param[]; current?: Param };

export function TemplateParameters({ node, form, params, setParams, register, children }: EditorProps) {
  const { t } = useTranslation();
  const { modal } = App.useApp();
  const ctx = useClientContext();
  const [selection, setSelection] = useState<Selection>();
  const bindings = bindingsFor(params, node.id);
  const close = () => setSelection(undefined);
  const bind = ({ field, title, current }: Selection, shared?: Param) => {
    const p = shared ?? {
      ...current,
      id: newNodeId(),
      title: current?.title ?? title.replace(/\s*[（(](?:可选|optional)[）)]$/i, ""),
      required: current?.required ?? true,
      bindings: [],
    };
    const apply = () => {
      setParams(bindField(params, { nodeId: node.id, field }, p));
      close();
    };
    if (isProviderField(field) && bindings.some((b) => b.field !== field && coversField(field, b.field))) {
      modal.confirm({ title: t("workflow.template.editor.replace"), content: t("workflow.template.editor.replace_hint"), onOk: apply });
    } else apply();
  };
  const open = async ({ field, title }: TemplateField) => {
    const current = bindings.find((b) => b.field === field)?.param;
    const nodes = templateNodes(ctx.document.toJSON() as WorkflowGraph);
    const target = { ...node, data: { ...node.data, config: form.getFieldsValue(true) } };
    const compatible = await Promise.all(
      params.map(async (p) => {
        const source = p.bindings[0];
        if (!source || p === current || p.bindings.some((b) => b.nodeId === node.id && b.field === field)) return false;
        const origin = nodes.find((n) => n.id === source.nodeId);
        return !!origin && canShare(target, origin, field, source.field);
      })
    );
    const other = params.filter((_, index) => compatible[index]);
    const selected = { field, title, current, target, other };
    if (current || other.length) setSelection(selected);
    else bind(selected);
  };
  return (
    <TemplateFieldContext.Provider value={{ bindings, open, register }}>
      {children}
      {selection &&
        (selection.current ? (
          <Settings
            node={selection.target}
            param={selection.current}
            close={close}
            save={(updated) => setParams(params.map((p) => (p.id === updated.id ? updated : p)))}
            fixed={() => {
              setParams(unbindField(params, node.id, selection.field));
              close();
            }}
            split={selection.current.bindings.length > 1 ? () => bind(selection) : undefined}
          />
        ) : (
          <Modal open title={selection.title} footer={null} onCancel={close}>
            <div className="flex flex-col gap-1">
              <Button type="text" className="justify-start" icon={<IconPlus size="1em" />} onClick={() => bind(selection)}>
                {t("workflow.template.editor.independent")}
              </Button>
              {selection.other.map((p) => (
                <Button key={p.id} type="text" className="justify-start" icon={<IconLink size="1em" />} onClick={() => bind(selection, p)}>
                  {t("workflow.template.editor.share", { name: p.title })}
                </Button>
              ))}
            </div>
          </Modal>
        ))}
    </TemplateFieldContext.Provider>
  );
}

export function ParameterList({ params, setParams, graph, onClose }: TemplateContextType & { graph: WorkflowGraph; onClose: () => void }) {
  const { t } = useTranslation();
  const [editing, setEditing] = useState<{ param: Param; node: WorkflowNode }>();
  const nodes = templateNodes(graph);
  const move = (index: number, delta: number) => setParams(moveParameter(params, index, index + delta));
  return (
    <Drawer title={t("workflow.template.editor.list")} open onClose={onClose} size={520}>
      {!params.length ? (
        <Empty description={t("workflow.template.editor.instructions")} />
      ) : (
        <>
          <div className="mb-3 text-sm text-foreground-muted">{t("workflow.template.editor.order")}</div>
          {params.map((p, i) => {
            const targets = p.bindings.map((b) => nodes.find((n) => n.id === b.nodeId)).filter((n): n is WorkflowNode => !!n);
            if (!targets.length) return null;
            return (
              <div key={p.id} className="flex items-center gap-2 border-b border-gray-200 py-3 dark:border-gray-700">
                <span className="w-5 shrink-0 text-xs text-foreground-muted">{i + 1}</span>
                <button
                  type="button"
                  className="min-w-0 flex-1 cursor-pointer border-0 bg-transparent text-start hover:text-primary"
                  onClick={() => setEditing({ param: p, node: targets[0] })}
                >
                  <span className="flex items-center gap-1.5 font-medium">
                    <span className="truncate">{p.title}</span>
                    <IconEdit size="1em" className="shrink-0 text-foreground-muted" />
                  </span>
                  <span className="mt-1 block text-xs text-foreground-muted">{targets.map((n) => nodeCaption(n, t)).join(" / ")}</span>
                </button>
                <Button
                  type="text"
                  disabled={i === 0}
                  aria-label={t("workflow.template.editor.up", { name: p.title })}
                  icon={<IconArrowUp size="1.15em" />}
                  onClick={() => move(i, -1)}
                />
                <Button
                  type="text"
                  disabled={i === params.length - 1}
                  aria-label={t("workflow.template.editor.down", { name: p.title })}
                  icon={<IconArrowDown size="1.15em" />}
                  onClick={() => move(i, 1)}
                />
              </div>
            );
          })}
        </>
      )}
      {editing && (
        <Settings {...editing} close={() => setEditing(undefined)} save={(updated) => setParams(params.map((p) => (p.id === updated.id ? updated : p)))} />
      )}
    </Drawer>
  );
}
