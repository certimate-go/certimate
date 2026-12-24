package providerschema

import "context"

type providerSchemaRepository interface {
	Get(ctx context.Context, providerType string, categories ...Category) (*Schema, error)
	List(ctx context.Context) ([]*Schema, error)
	GetEnvelope(ctx context.Context, providerType string, categories ...Category) (*Envelope, bool, error)
	ListEnvelopes(ctx context.Context) ([]*Envelope, error)
}
