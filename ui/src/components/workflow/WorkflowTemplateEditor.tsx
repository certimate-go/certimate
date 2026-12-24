import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { FlowLayoutDefault } from "@flowgram.ai/fixed-layout-editor";
import { IconBraces, IconEye } from "@tabler/icons-react";
import { Alert, App, Button, Drawer, Input } from "antd";
import { ClientResponseError } from "pocketbase";

import { saveWorkflowTemplate } from "@/api/collections/workflowTemplate";
import { type WorkflowGraph, newNode } from "@/domain/workflow";
import { type WorkflowTemplateDraft, type WorkflowTemplateModel, pruneBindings, stripBindings, templateNodes } from "@/domain/workflowTemplate";
import { unwrapErrMsg } from "@/utils/error";

import { WorkflowDesigner, type WorkflowDesignerInstance, WorkflowNodeDrawer, WorkflowToolbar } from "./designer";
import { TemplateContext } from "./designer/forms/_context";
import { canShare } from "./designer/forms/templateFields";
import { ParameterList } from "./designer/forms/TemplateParameters";
import WorkflowTemplateApplyDrawer from "./WorkflowTemplateApplyDrawer";

interface Props {
  original?: WorkflowTemplateModel;
  source?: WorkflowGraph;
  onClose: () => void;
  onSaved?: () => void;
}

const WorkflowTemplateEditor = ({ original, source, onClose, onSaved }: Props) => {
  const { t } = useTranslation();
  const { message, modal } = App.useApp();
  const designer = useRef<WorkflowDesignerInstance>(null);
  const { drawerProps, ...drawer } = WorkflowNodeDrawer.useDrawer();
  const [name, setName] = useState(original?.name ?? "");
  const [description, setDescription] = useState(original?.description ?? "");
  const [params, setParams] = useState(original?.params ?? []);
  const [initial] = useState<WorkflowGraph>(() => {
    const graph = structuredClone(original?.graph ?? source ?? { nodes: [newNode("start"), newNode("end")] });
    const nodes = templateNodes(graph);
    for (const p of original?.params ?? []) {
      if (p.defaultValue === undefined) continue;
      for (const b of p.bindings) {
        const config = nodes.find((n) => n.id === b.nodeId)?.data.config;
        if (!config) continue;
        if (b.field.startsWith("providerConfig."))
          config.providerConfig = { ...(config.providerConfig as Record<string, unknown>), [b.field.split(".")[1]]: p.defaultValue };
        else config[b.field] = p.defaultValue;
      }
    }
    return graph;
  });
  const [busy, setBusy] = useState(false);
  const [listGraph, setListGraph] = useState<WorkflowGraph>();
  const [preview, setPreview] = useState<WorkflowTemplateDraft>();
  const [error, setError] = useState("");
  const snapshot = () => {
    const graph = designer.current!.document.toJSON() as WorkflowGraph;
    const current = pruneBindings(params, graph);
    return { name: name.trim(), description: description.trim(), graph: stripBindings(graph, current), params: current };
  };
  const save = async () => {
    if (!name.trim()) {
      setError(t("workflow.template.save.form.name.errmsg.invalid"));
      return;
    }
    setBusy(true);
    setError("");
    try {
      const draft = snapshot();
      if (draft.params.some((p) => !p.title.trim())) {
        setError(t("workflow.template.editor.title"));
        return;
      }
      // A provider or challenge may have changed since a parameter was shared.
      const nodes = new Map(templateNodes(draft.graph).map((node) => [node.id, node]));
      for (const param of draft.params) {
        const [first, ...rest] = param.bindings;
        const origin = nodes.get(first.nodeId)!;
        if (!(await Promise.all(rest.map((b) => canShare(nodes.get(b.nodeId)!, origin, b.field, first.field)))).every(Boolean)) {
          setError(t("workflow.template.editor.incompatible", { name: param.title }));
          return;
        }
      }
      await saveWorkflowTemplate(draft, original);
      message.success(t("workflow.template.save.text.saved"));
      onClose();
      onSaved?.();
    } catch (err) {
      setError(err instanceof ClientResponseError && err.status === 409 ? t("workflow.template.apply.revision_conflict.description") : unwrapErrMsg(err));
    } finally {
      setBusy(false);
    }
  };
  const cancel = () => modal.confirm({ title: t("workflow.template.editor.discard"), onOk: onClose });
  return (
    <Drawer
      open
      size="100%"
      title={original ? t("preset.workflow.menu.edit") : t("workflow.template.editor.new")}
      onClose={cancel}
      mask={{ closable: false }}
      styles={{ body: { padding: 0 } }}
      extra={
        <div className="flex gap-2">
          <Button
            icon={<IconBraces size="1em" />}
            aria-label={t("workflow.template.editor.list")}
            onClick={() => {
              const draft = snapshot();
              setParams(draft.params);
              setListGraph(draft.graph);
            }}
          >
            <span className="hidden sm:inline">
              {t("workflow.template.editor.list")} · {params.length}
            </span>
          </Button>
          <Button aria-label={t("preset.workflow.menu.preview")} icon={<IconEye size="1em" />} onClick={() => setPreview(snapshot())}>
            <span className="hidden sm:inline">{t("preset.workflow.menu.preview")}</span>
          </Button>
          <Button type="primary" loading={busy} onClick={save}>
            {t("common.button.save")}
          </Button>
        </div>
      }
    >
      <div className="flex h-full flex-col">
        <div className="grid grid-cols-1 gap-3 px-6 py-4 md:grid-cols-2">
          <Input
            aria-label={t("preset.form.name.label")}
            placeholder={t("preset.form.name.placeholder")}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <Input
            aria-label={t("workflow.template.save.form.description.label")}
            placeholder={t("workflow.template.save.form.description.placeholder")}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
          <div className="text-xs text-foreground-muted md:col-span-2">{t("workflow.template.editor.instructions")}</div>
          {error && <Alert className="md:col-span-2" showIcon title={error} type="error" />}
        </div>
        <div className="relative min-h-0 flex-1 overflow-hidden border-t border-gray-200 dark:border-gray-700">
          <TemplateContext.Provider value={{ params, setParams }}>
            <WorkflowDesigner
              ref={designer}
              initialData={initial}
              defaultLayout={FlowLayoutDefault.VERTICAL_FIXED_LAYOUT}
              onNodeClick={(_, node) => drawer.open(node)}
            >
              <div className="absolute right-4 bottom-4 z-10">
                <WorkflowToolbar showMinimap={false} />
              </div>
              {drawerProps.node && <WorkflowNodeDrawer key={drawerProps.node.id} {...drawerProps} />}
            </WorkflowDesigner>
          </TemplateContext.Provider>
        </div>
      </div>
      {listGraph && <ParameterList graph={listGraph} params={params} setParams={setParams} onClose={() => setListGraph(undefined)} />}
      {preview && <WorkflowTemplateApplyDrawer template={preview} onClose={() => setPreview(undefined)} />}
    </Drawer>
  );
};
export default WorkflowTemplateEditor;
