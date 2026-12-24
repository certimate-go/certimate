package handlers

import (
	"context"

	"ganigeorgiev.com/pocketbase/pocketbase/core"
	"ganigeorgiev.com/pocketbase/pocketbase/tools/router"

	"github.com/certimate-go/certimate/internal/domain/dtos"
	"github.com/certimate-go/certimate/internal/rest/resp"
)

type workflowTemplateService interface {
	Instantiate(ctx context.Context, id string, req *dtos.WorkflowTemplateInstantiateReq) (*dtos.WorkflowTemplateInstantiateResp, error)
}

type WorkflowTemplatesHandler struct {
	service workflowTemplateService
}

func NewWorkflowTemplatesHandler(router *router.RouterGroup[*core.RequestEvent], service workflowTemplateService) {
	handler := &WorkflowTemplatesHandler{
		service: service,
	}

	router.POST("/workflow-templates/{templateId}/instantiate", handler.instantiate)
}

func (handler *WorkflowTemplatesHandler) instantiate(e *core.RequestEvent) error {
	req := &dtos.WorkflowTemplateInstantiateReq{}
	if err := e.BindBody(req); err != nil {
		return resp.Err(e, err)
	}

	res, err := handler.service.Instantiate(e.Request.Context(), e.Request.PathValue("templateId"), req)
	if err != nil {
		return resp.Err(e, err)
	}

	return resp.Ok(e, res)
}
