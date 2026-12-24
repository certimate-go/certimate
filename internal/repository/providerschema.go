package repository

import (
	"context"
	"fmt"

	"github.com/certimate-go/certimate/internal/domain"
	"github.com/certimate-go/certimate/internal/providerschema"
)

type ProviderSchemaRepository struct{}

func NewProviderSchemaRepository() *ProviderSchemaRepository {
	return &ProviderSchemaRepository{}
}

func (r *ProviderSchemaRepository) Get(_ context.Context, providerType string, categories ...providerschema.Category) (*providerschema.Schema, error) {
	schema, err := providerschema.Registries.Get(providerType, categories...)
	if err != nil {
		return nil, domain.NewError(domain.ErrRecordNotFound.Code, fmt.Sprintf("schema for provider %q not found", providerType))
	}
	return schema, nil
}

func (r *ProviderSchemaRepository) List(_ context.Context) ([]*providerschema.Schema, error) {
	return providerschema.Registries.List(), nil
}

func (r *ProviderSchemaRepository) GetEnvelope(_ context.Context, providerType string, categories ...providerschema.Category) (*providerschema.Envelope, bool, error) {
	env, ok := providerschema.Envelopes.GetEnvelope(providerType, categories...)
	return env, ok, nil
}

func (r *ProviderSchemaRepository) ListEnvelopes(_ context.Context) ([]*providerschema.Envelope, error) {
	return providerschema.Envelopes.ListEnvelopes(), nil
}
