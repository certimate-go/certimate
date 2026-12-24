package workflowtemplate

import (
	"context"

	"github.com/certimate-go/certimate/internal/domain"
	"github.com/certimate-go/certimate/internal/providerschema"
)

type workflowRepository interface {
	Save(ctx context.Context, workflow *domain.Workflow) (*domain.Workflow, error)
}

type accessRepository interface {
	GetById(ctx context.Context, id string) (*domain.Access, error)
}

type providerSchemaService interface {
	GetByProviderType(ctx context.Context, providerType string, categories ...providerschema.Category) (*providerschema.Envelope, error)
}
