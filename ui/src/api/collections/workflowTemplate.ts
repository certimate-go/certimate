import type { WorkflowTemplateDraft, WorkflowTemplateModel } from "@/domain/workflowTemplate";

import { COLLECTION_NAME_WORKFLOW_TEMPLATE, getPocketBase } from "../_pocketbase";

const templates = getPocketBase().collection<WorkflowTemplateModel>(COLLECTION_NAME_WORKFLOW_TEMPLATE);

export const listWorkflowTemplates = () => templates.getFullList({ sort: "-created", requestKey: null });
export const getWorkflowTemplate = (id: string) => templates.getOne(id, { requestKey: null });
export const saveWorkflowTemplate = (draft: WorkflowTemplateDraft, original?: WorkflowTemplateModel) =>
  original ? templates.update(original.id, { ...draft, revision: original.revision }) : templates.create(draft);
export const removeWorkflowTemplate = (id: string) => templates.delete(id);
