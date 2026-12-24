import { post as httpPost } from "./_api";

export const instantiateWorkflowTemplate = async (
  id: string,
  body: { revision: number; name: string; description?: string; params: Record<string, unknown> }
) => {
  const resp = await httpPost<{ workflowId: string }>({ url: `/api/workflow-templates/${encodeURIComponent(id)}/instantiate`, body });
  return resp.data;
};
