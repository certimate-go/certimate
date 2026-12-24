package domain

const CollectionNameWorkflowTemplate = "workflow_template"

type WorkflowTemplate struct {
	Graph  *WorkflowGraph          `json:"graph"`
	Params []WorkflowTemplateParam `json:"params"`
}

// A binding is relative to node.data.config. Only named fields, never graph paths,
// are accepted. A provider selection includes its dependent credentials and options.
type WorkflowTemplateBinding struct {
	NodeId string `json:"nodeId"`
	Field  string `json:"field"`
}

type WorkflowTemplateParam struct {
	Id           string                    `json:"id"`
	Title        string                    `json:"title"`
	Description  string                    `json:"description,omitempty"`
	Required     bool                      `json:"required"`
	DefaultValue any                       `json:"defaultValue,omitempty"`
	Bindings     []WorkflowTemplateBinding `json:"bindings"`
}
