package providerschema

import (
	"fmt"
	"sort"
	"sync"
)

// A provider can expose independent forms for credentials, issuance and deployment.
type registry struct {
	mu      sync.RWMutex
	schemas map[envelopeKey]*Schema
}

func newRegistry() *registry {
	return &registry{schemas: make(map[envelopeKey]*Schema)}
}

var Registries = newRegistry()

func (r *registry) Register(name string, schema *Schema) error {
	if schema == nil || schema.Provider != name {
		return fmt.Errorf("providerschema: missing or mismatched schema for %q", name)
	}
	r.mu.Lock()
	defer r.mu.Unlock()
	key := envelopeKey{name, schema.Category}
	if _, exists := r.schemas[key]; exists {
		return fmt.Errorf("providerschema: schema for %s/%s already registered", schema.Category, name)
	}
	r.schemas[key] = schema
	return nil
}

func (r *registry) MustRegister(name string, schema *Schema) {
	if err := r.Register(name, schema); err != nil {
		panic(err)
	}
}

func lookup[T any](entries map[envelopeKey]*T, name string, categories []Category) (*T, bool) {
	if len(categories) > 0 && categories[0] != "" {
		entry, ok := entries[envelopeKey{name, categories[0]}]
		return entry, ok
	}
	// Preserve the category-less lookup order used by older API callers.
	for _, category := range []Category{CategoryDeploy, CategoryAccess, CategoryApply, CategoryNotify, CategoryPurge, ""} {
		if entry, ok := entries[envelopeKey{name, category}]; ok {
			return entry, true
		}
	}
	return nil, false
}

func (r *registry) Get(name string, categories ...Category) (*Schema, error) {
	r.mu.RLock()
	defer r.mu.RUnlock()
	if schema, ok := lookup(r.schemas, name, categories); ok {
		return schema, nil
	}
	return nil, fmt.Errorf("providerschema: schema for %q not registered", name)
}

func (r *registry) Has(name string, categories ...Category) bool {
	r.mu.RLock()
	defer r.mu.RUnlock()
	_, ok := lookup(r.schemas, name, categories)
	return ok
}

func (r *registry) List() []*Schema {
	r.mu.RLock()
	defer r.mu.RUnlock()
	out := make([]*Schema, 0, len(r.schemas))
	for _, schema := range r.schemas {
		out = append(out, schema)
	}
	sort.Slice(out, func(i, j int) bool {
		if out[i].Provider == out[j].Provider {
			return out[i].Category < out[j].Category
		}
		return out[i].Provider < out[j].Provider
	})
	return out
}

type EnvelopeRegistry interface {
	RegisterEnvelope(string, *Envelope) error
	GetEnvelope(string, ...Category) (*Envelope, bool)
	ListEnvelopes() []*Envelope
	UnregisterEnvelope(string)
	ReplaceOwner(string, []*Envelope)
}

type envelopeKey struct {
	name     string
	category Category
}

type envelopeRegistry struct {
	mu            sync.RWMutex
	envelopes     map[envelopeKey]*Envelope
	contributions map[string]map[envelopeKey]*Envelope
	owners        map[envelopeKey]string
}

func (r *envelopeRegistry) RegisterEnvelope(name string, env *Envelope) error {
	r.mu.Lock()
	defer r.mu.Unlock()
	if env == nil {
		return fmt.Errorf("providerschema: envelope must not be nil")
	}
	key := envelopeKey{name, env.Category}
	if _, exists := r.envelopes[key]; exists {
		return fmt.Errorf("providerschema: envelope for %q already registered", name)
	}
	r.envelopes[key] = env
	return nil
}

func (r *envelopeRegistry) GetEnvelope(name string, categories ...Category) (*Envelope, bool) {
	r.mu.RLock()
	defer r.mu.RUnlock()
	return lookup(r.envelopes, name, categories)
}

func (r *envelopeRegistry) ListEnvelopes() []*Envelope {
	r.mu.RLock()
	defer r.mu.RUnlock()
	out := make([]*Envelope, 0, len(r.envelopes))
	for _, env := range r.envelopes {
		out = append(out, env)
	}
	sort.Slice(out, func(i, j int) bool {
		if out[i].Provider == out[j].Provider {
			return out[i].Category < out[j].Category
		}
		return out[i].Provider < out[j].Provider
	})
	return out
}

func (r *envelopeRegistry) UnregisterEnvelope(name string) {
	r.mu.Lock()
	defer r.mu.Unlock()
	for key := range r.envelopes {
		if key.name == name {
			delete(r.envelopes, key)
			delete(r.owners, key)
			for _, contribution := range r.contributions {
				delete(contribution, key)
			}
		}
	}
}

func (r *envelopeRegistry) ReplaceOwner(owner string, envs []*Envelope) {
	r.mu.Lock()
	defer r.mu.Unlock()
	next := make(map[envelopeKey]*Envelope, len(envs))
	for _, env := range envs {
		next[envelopeKey{env.Provider, env.Category}] = env
	}
	if len(next) == 0 {
		delete(r.contributions, owner)
	} else {
		r.contributions[owner] = next
	}
	for key, previousOwner := range r.owners {
		if env, ok := r.contributions[previousOwner][key]; ok {
			r.envelopes[key] = env
		} else {
			delete(r.envelopes, key)
			delete(r.owners, key)
		}
	}
	names := make([]string, 0, len(r.contributions))
	for name := range r.contributions {
		names = append(names, name)
	}
	sort.Strings(names)
	for _, name := range names {
		for key, env := range r.contributions[name] {
			if _, ok := r.envelopes[key]; !ok {
				r.envelopes[key] = env
				r.owners[key] = name
			}
		}
	}
}

func newEnvelopeRegistry() EnvelopeRegistry {
	return &envelopeRegistry{envelopes: make(map[envelopeKey]*Envelope), contributions: make(map[string]map[envelopeKey]*Envelope), owners: make(map[envelopeKey]string)}
}

var Envelopes = newEnvelopeRegistry()
