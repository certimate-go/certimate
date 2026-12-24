package dtos

type WorkflowTemplateInstantiateReq struct {
	Revision    int            `json:"revision"`
	Name        string         `json:"name"`
	Description string         `json:"description"`
	Params      map[string]any `json:"params"`
}

type WorkflowTemplateInstantiateResp struct {
	WorkflowId string `json:"workflowId"`
}
