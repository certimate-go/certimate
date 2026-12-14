import { produce } from "immer";
import { isEqual } from "radash";
import { create } from "zustand";

import { get as getWorkflow, save as saveWorkflow, subscribe as subscribeWorkflow } from "@/api/collections/workflow";
import { WORKFLOW_NODE_TYPES, type WorkflowGraph, type WorkflowModel, type WorkflowNodeConfigForStart } from "@/domain/workflow";

export interface WorkflowState {
  workflow: WorkflowModel;
  loading: boolean;
  loadedAtOnce: boolean;
}

export interface WorkflowActions {
  init(id: string): void;
  destroy(): void;

  setName: (name: Required<WorkflowModel>["name"]) => void;
  setDescription: (description: Required<WorkflowModel>["description"]) => void;
  setEnabled(enabled: Required<WorkflowModel>["enabled"]): void;

  orchestrate(graph: WorkflowGraph): void;
  publish(): void;
  rollback(): void;
}

export interface WorkflowStore extends WorkflowState, WorkflowActions {}

const useWorkflowStore = create<WorkflowStore>((set, get) => {
  const ensureLoaded = () => {
    if (!get().loadedAtOnce) throw "Workflow not loaded yet";
  };

  let unsubscriber: (() => void) | undefined;

  return {
    workflow: {} as WorkflowModel,
    loading: false,
    loadedAtOnce: false,

    init: async (id: string) => {
      if (get().loading) return;
      if (get().loadedAtOnce && get().workflow.id === id) return;

      set({ workflow: { id: id } as WorkflowModel, loading: true });
      try {
        const data = await getWorkflow(id);
        set({ workflow: data, loading: false, loadedAtOnce: true });
      } catch {
        set({ loading: false });
      }

      unsubscriber ??= await subscribeWorkflow(id, (cb) => {
        if (cb.record.id !== get().workflow.id) return;

        set({ workflow: cb.record });
      });
    },

    destroy: () => {
      unsubscriber?.();
      unsubscriber = void 0;

      set({
        workflow: {} as WorkflowModel,
        loading: false,
        loadedAtOnce: false,
      });
    },

    setName: async (name) => {
      ensureLoaded();

      const resp = await saveWorkflow({
        id: get().workflow.id!,
        name: name || "",
      });

      set((state) => {
        return {
          workflow: produce(state.workflow, (draft) => {
            draft.name = resp.name;
          }),
        };
      });
    },

    setDescription: async (description) => {
      ensureLoaded();

      const resp = await saveWorkflow({
        id: get().workflow.id!,
        description: description || "",
      });

      set((state) => {
        return {
          workflow: produce(state.workflow, (draft) => {
            draft.description = resp.description;
          }),
        };
      });
    },

    setEnabled: async (enabled) => {
      ensureLoaded();

      const resp = await saveWorkflow({
        id: get().workflow.id!,
        enabled: enabled,
      });

      set((state) => {
        return {
          workflow: produce(state.workflow, (draft) => {
            draft.enabled = resp.enabled;
          }),
        };
      });
    },

    orchestrate: async (graph) => {
      ensureLoaded();

      const resp = await saveWorkflow({
        id: get().workflow.id!,
        graphDraft: graph,
        hasDraft: !isEqual(graph, get().workflow.graphContent),
      });

      set((state) => {
        return {
          workflow: produce(state.workflow, (draft) => {
            draft.graphDraft = resp.graphDraft;
            draft.hasDraft = resp.hasDraft;
          }),
        };
      });
    },

    publish: async () => {
      ensureLoaded();

      const graph = get().workflow.graphDraft!;
      if (graph?.nodes?.[0]?.type !== WORKFLOW_NODE_TYPES.START) throw "Workflow nodes tree of draft is malformed.";
      const startConfig = graph.nodes[0].data.config as WorkflowNodeConfigForStart;
      const resp = await saveWorkflow({
        id: get().workflow.id!,
        trigger: startConfig.trigger,
        triggerCron: startConfig.triggerCron,
        graphContent: graph,
        hasContent: true,
        hasDraft: false,
      });

      set((state) => {
        return {
          workflow: produce(state.workflow, (draft) => {
            draft.trigger = resp.trigger;
            draft.triggerCron = resp.triggerCron;
            draft.graphContent = resp.graphContent;
            draft.hasContent = resp.hasContent;
            draft.hasDraft = resp.hasDraft;
          }),
        };
      });
    },

    rollback: async () => {
      ensureLoaded();

      const graph = get().workflow.graphContent!;
      if (graph?.nodes?.[0]?.type !== WORKFLOW_NODE_TYPES.START) throw "Workflow nodes of content is malformed.";
      const startConfig = graph.nodes[0].data.config as WorkflowNodeConfigForStart;
      const resp = await saveWorkflow({
        id: get().workflow.id!,
        trigger: startConfig.trigger,
        triggerCron: startConfig.triggerCron,
        hasContent: true,
        graphDraft: graph,
        hasDraft: false,
      });

      set((state) => {
        return {
          workflow: produce(state.workflow, (draft) => {
            draft.trigger = resp.trigger;
            draft.triggerCron = resp.triggerCron;
            draft.hasContent = resp.hasContent;
            draft.graphDraft = resp.graphDraft;
            draft.hasDraft = resp.hasDraft;
          }),
        };
      });
    },
  };
});

export default useWorkflowStore;
