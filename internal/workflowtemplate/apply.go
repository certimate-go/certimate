package workflowtemplate

import (
	"context"
	"fmt"
	"maps"
	"strings"

	"github.com/certimate-go/certimate/internal/domain"
	"github.com/certimate-go/certimate/internal/providerschema"
)

func (s *WorkflowTemplateService) apply(ctx context.Context, params []domain.WorkflowTemplateParam, values map[string]any, nodes map[string]*domain.WorkflowNode, schemas map[string]*providerschema.Envelope) error {
	// First resolve every value. Visibility and requiredness may depend on a
	// later parameter, and a shared field can be visible in only some nodes.
	for _, p := range params {
		value, ok := values[p.Id]
		if !ok {
			value = p.DefaultValue
		}
		for _, b := range p.Bindings {
			n := nodes[b.NodeId]
			c := n.Data.Config
			switch b.Field {
			case "provider", "caProvider":
				group, ok := value.(map[string]any)
				if !ok {
					return fmt.Errorf("%s: provider selection is required", p.Title)
				}
				for key := range group {
					if key != "provider" && key != "providerAccessId" && (key != "providerConfig" || b.Field == "caProvider") {
						return fmt.Errorf("%s: unknown setting %s", p.Title, key)
					}
				}
				provider, _ := group["provider"].(string)
				if provider == "" {
					return fmt.Errorf("%s: provider is required", p.Title)
				}
				c[b.Field] = provider
				c[b.Field+"AccessId"], _ = group["providerAccessId"].(string)
				if b.Field == "provider" {
					schemas[n.Id] = s.schema(ctx, n)
					opts, ok := group["providerConfig"].(map[string]any)
					if group["providerConfig"] != nil && !ok {
						return fmt.Errorf("%s: invalid provider configuration", p.Title)
					}
					for k, v := range opts {
						if !allowedOption(schemas[n.Id], k) || !validValue("providerConfig."+k, schemas[n.Id], v) {
							return fmt.Errorf("%s: invalid provider option %q", p.Title, k)
						}
					}
					c["providerConfig"] = maps.Clone(opts)
				}
			default:
				if !validValue(b.Field, schemas[n.Id], value) {
					return fmt.Errorf("%s: invalid value", p.Title)
				}
				if key, nested := strings.CutPrefix(b.Field, "providerConfig."); nested {
					if options(c) == nil {
						c["providerConfig"] = map[string]any{}
					}
					options(c)[key] = value
				} else if value != nil {
					c[b.Field] = value
				}
			}
		}
	}
	for _, p := range params {
		for _, b := range p.Bindings {
			n := nodes[b.NodeId]
			c := n.Data.Config
			value := c[b.Field]
			if key, nested := strings.CutPrefix(b.Field, "providerConfig."); nested {
				opts := options(c)
				if !visible(schemas[n.Id], key, opts) {
					delete(opts, key)
					continue
				}
				value = opts[key]
				if value == nil {
					delete(opts, key)
				}
			}
			if p.Required && isEmptyValue(value) {
				return fmt.Errorf("%s: value is required", p.Title)
			}
		}
	}
	return nil
}

// Match the native values produced by node controls, including HTML numeric
// inputs which may supply their number as a string.
func validValue(field string, env *providerschema.Envelope, v any) bool {
	if v == nil {
		return true
	}
	_, text := v.(string)
	_, boolean := v.(bool)
	if key, nested := strings.CutPrefix(field, "providerConfig."); nested {
		col := findColumn(env, key)
		if col == nil {
			return false
		}
		if isEmptyValue(v) {
			return true
		}
		return checkValueType(col, v) == nil
	}
	switch field {
	case "disableCommonName", "disableARI", "disableFollowCNAME", "skipOnLastSucceeded", "skipOnAllPrevSkipped", "certificateUrlSkipTlsVerify", "privateKeyUrlSkipTlsVerify":
		return boolean
	case "wait", "port", "expiredDays", "dnsPropagationWait", "dnsPropagationTimeout", "dnsPropagationPollingInterval", "dnsTTL", "httpDelayWait", "skipBeforeExpiryDays":
		if v == "" {
			return true
		}
		_, err := toFloat64(v)
		return err == nil
	default:
		return text
	}
}

func visible(env *providerschema.Envelope, key string, opts map[string]any) bool {
	col := findColumn(env, key)
	if col == nil {
		return false
	}
	for _, cond := range col.VisibleWhen {
		if !matchCondition(cond, func(field string) any {
			if opts[field] != nil {
				return opts[field]
			}
			if dep := findColumn(env, field); dep != nil && dep.DefaultOnMissing {
				return dep.Default
			}
			return nil
		}) {
			return false
		}
	}
	return true
}
