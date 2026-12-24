package workflowtemplate

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"strings"

	"ganigeorgiev.com/pocketbase/pocketbase/apis"
	"ganigeorgiev.com/pocketbase/pocketbase/core"

	"github.com/certimate-go/certimate/internal/domain"
	"github.com/certimate-go/certimate/internal/domain/dtos"
)

type WorkflowTemplateService struct {
	pb                core.App
	workflowRepo      workflowRepository
	accessRepo        accessRepository
	providerSchemaSvc providerSchemaService
}

func NewWorkflowTemplateService(pb core.App, workflows workflowRepository, accesses accessRepository, schemas providerSchemaService) *WorkflowTemplateService {
	return &WorkflowTemplateService{pb: pb, workflowRepo: workflows, accessRepo: accesses, providerSchemaSvc: schemas}
}

func (s *WorkflowTemplateService) RegisterHooks() {
	s.pb.OnRecordCreateRequest(domain.CollectionNameWorkflowTemplate).BindFunc(func(e *core.RecordRequestEvent) error {
		return s.save(e, 1)
	})
	s.pb.OnRecordUpdateRequest(domain.CollectionNameWorkflowTemplate).BindFunc(func(e *core.RecordRequestEvent) error {
		info, err := e.RequestInfo()
		if err != nil {
			return err
		}
		// Read the current revision and submit the PB form in the same write transaction.
		pb := e.App
		return pb.RunInTransaction(func(tx core.App) error {
			current, err := tx.FindRecordById(e.Collection, e.Record.Id)
			if err != nil {
				return err
			}
			revision := current.GetInt("revision")
			if info.Body["revision"] == nil || e.Record.GetInt("revision") != revision || e.Record.Original().GetInt("revision") != revision {
				return apis.NewApiError(409, "Template revision conflict", nil)
			}
			e.App = tx
			defer func() { e.App = pb }()
			return s.save(e, revision+1)
		})
	})
}

// Decode fresh copies on every call. Instantiation must never mutate the template.
func readTemplate(record *core.Record) (*domain.WorkflowTemplate, error) {
	t := &domain.WorkflowTemplate{}
	if err := record.UnmarshalJSONField("graph", &t.Graph); err != nil || t.Graph == nil {
		return nil, fmt.Errorf("invalid template graph")
	}
	if err := record.UnmarshalJSONField("params", &t.Params); err != nil {
		return nil, fmt.Errorf("invalid template parameters")
	}
	if t.Params == nil {
		t.Params = []domain.WorkflowTemplateParam{}
	}
	return t, nil
}

func (s *WorkflowTemplateService) save(e *core.RecordRequestEvent, revision int) error {
	r := e.Record
	name := strings.TrimSpace(r.GetString("name"))
	if name == "" {
		return apis.NewBadRequestError("Template name is required", nil)
	}
	t, err := readTemplate(r)
	if err == nil {
		err = s.prepare(e.Request.Context(), t, nil, false)
	}
	if err != nil {
		return apis.NewBadRequestError(err.Error(), nil)
	}
	r.Set("name", name)
	r.Set("graph", t.Graph)
	r.Set("params", t.Params)
	r.Set("formatVersion", 2)
	r.Set("revision", revision)
	return e.Next()
}

func (s *WorkflowTemplateService) Instantiate(ctx context.Context, id string, req *dtos.WorkflowTemplateInstantiateReq) (*dtos.WorkflowTemplateInstantiateResp, error) {
	record, err := s.pb.FindRecordById(domain.CollectionNameWorkflowTemplate, id)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, domain.ErrRecordNotFound
	}
	if err != nil {
		return nil, err
	}
	if record.GetInt("revision") != req.Revision {
		return nil, domain.ErrRevisionConflict
	}
	name := strings.TrimSpace(req.Name)
	if name == "" {
		return nil, domain.NewError(400, "Workflow name is required")
	}
	t, err := readTemplate(record)
	if err == nil {
		err = s.prepare(ctx, t, req.Params, true)
	}
	if err != nil {
		return nil, domain.NewError(400, err.Error())
	}
	workflow := &domain.Workflow{Name: name, Description: strings.TrimSpace(req.Description), GraphDraft: t.Graph, HasDraft: true}
	if _, err := s.workflowRepo.Save(ctx, workflow); err != nil {
		return nil, err
	}
	return &dtos.WorkflowTemplateInstantiateResp{WorkflowId: workflow.Id}, nil
}
