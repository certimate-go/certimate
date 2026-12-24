package providerschema

const SchemaVersion = "form/v1"

type Envelope struct {
	SchemaVersion string         `json:"schemaVersion"`
	Provider      string         `json:"provider"`
	Category      Category       `json:"category"`
	Schema        EnvelopeSchema `json:"schema"`
}

type EnvelopeSchema struct {
	NoticeKey  string   `json:"noticeKey,omitempty"`
	NoticeHtml bool     `json:"noticeHtml,omitempty"`
	Columns    []Column `json:"columns"`
}

type Column = Field

func Emit(s *Schema) *Envelope {
	columns := make([]Column, len(s.Fields))
	for i := range s.Fields {
		columns[i] = emitColumn(&s.Fields[i])
	}
	return &Envelope{
		SchemaVersion: SchemaVersion,
		Provider:      s.Provider,
		Category:      s.Category,
		Schema:        EnvelopeSchema{Columns: columns, NoticeKey: s.NoticeKey, NoticeHtml: s.NoticeHtml},
	}
}

func emitColumn(f *Field) Column {
	col := *f
	col.Dependencies = dependencies(f)
	col.Options = emitOptions(f)
	return col
}

func emitOptions(f *Field) []Option {
	switch f.ValueType {
	case ValueTypeSelect, ValueTypeRadio, ValueTypeAutocomplete, ValueTypeCode:
		return f.Options
	}
	return nil
}

func dependencies(f *Field) []string {
	seen := make(map[string]struct{})
	var deps []string
	add := func(field string) {
		if field == "" {
			return
		}
		if _, ok := seen[field]; ok {
			return
		}
		seen[field] = struct{}{}
		deps = append(deps, field)
	}
	for _, c := range f.VisibleWhen {
		add(c.Field)
	}
	for _, c := range f.ExtraWhen {
		add(c.Field)
	}
	for _, c := range f.RequiredWhen {
		add(c.Field)
	}
	for _, r := range f.ValidateWhen {
		add(r.Field)
	}
	return deps
}
