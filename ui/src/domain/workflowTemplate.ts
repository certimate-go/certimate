import type { WorkflowGraph, WorkflowNode } from "./workflow";

export type TemplateBinding = { nodeId: string; field: string };

export interface WorkflowTemplateParam {
  id: string;
  title: string;
  description?: string;
  required: boolean;
  defaultValue?: unknown;
  bindings: TemplateBinding[];
}

export interface WorkflowTemplateDraft {
  name: string;
  description?: string;
  graph: WorkflowGraph;
  params: WorkflowTemplateParam[];
}

export interface WorkflowTemplateModel extends WorkflowTemplateDraft, BaseModel {
  revision: number;
}

export const templateNodes = (graph: WorkflowGraph): WorkflowNode[] => {
  const flatten = (nodes: WorkflowNode[]): WorkflowNode[] => nodes.flatMap((node) => [node, ...flatten(node.blocks ?? [])]);
  return flatten(graph.nodes);
};

export const isProviderField = (field: string) => field === "provider" || field === "caProvider";
export const coversField = (field: string, key: string) =>
  field === key || (isProviderField(field) && (key === field + "AccessId" || key === field + "Config" || key.startsWith(field + "Config.")));

export const bindingsFor = (params: WorkflowTemplateParam[], nodeId: string) =>
  params.flatMap((param) => param.bindings.filter((b) => b.nodeId === nodeId).map(({ field }) => ({ field, param })));

export const unbindField = (params: WorkflowTemplateParam[], nodeId: string, field: string) =>
  params.map((p) => ({ ...p, bindings: p.bindings.filter((b) => b.nodeId !== nodeId || !coversField(field, b.field)) })).filter((p) => p.bindings.length);

export const pruneBindings = (params: WorkflowTemplateParam[], graph: WorkflowGraph) => {
  const nodes = new Set(templateNodes(graph).map((node) => node.id));
  return params.map((p) => ({ ...p, bindings: p.bindings.filter((b) => nodes.has(b.nodeId)) })).filter((p) => p.bindings.length);
};

// Also strip on the server. Never send the source workflow's variable values
// (in particular credentials and private keys) as part of the template.
export const stripBindings = (graph: WorkflowGraph, params: WorkflowTemplateParam[]) => {
  const copy: WorkflowGraph = JSON.parse(JSON.stringify(graph));
  for (const node of templateNodes(copy)) {
    const config = node.data.config ?? {};
    for (const { field } of bindingsFor(params, node.id)) {
      if (field.startsWith("providerConfig.")) {
        const options = config.providerConfig as Record<string, unknown> | undefined;
        if (options) delete options[field.slice("providerConfig.".length)];
      } else {
        for (const key of Object.keys(config)) if (coversField(field, key)) delete config[key];
      }
    }
  }
  return copy;
};

export function bindField(params: WorkflowTemplateParam[], binding: TemplateBinding, parameter: WorkflowTemplateParam) {
  const remaining = unbindField(params, binding.nodeId, binding.field);
  const existing = remaining.find((p) => p.id === parameter.id);
  if (!existing) return [...remaining, { ...parameter, bindings: [binding] }];
  return remaining.map((p) => (p === existing ? { ...p, bindings: [...p.bindings, binding] } : p));
}

export function moveParameter(params: WorkflowTemplateParam[], from: number, to: number) {
  if (from < 0 || to < 0 || from >= params.length || to >= params.length || from === to) return params;
  const result = params.slice();
  result.splice(to, 0, ...result.splice(from, 1));
  return result;
}
