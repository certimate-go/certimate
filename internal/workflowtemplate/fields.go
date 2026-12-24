package workflowtemplate

import (
	"context"
	"fmt"
	"regexp"
	"slices"
	"strings"

	"github.com/certimate-go/certimate/internal/certacme/certifiers"
	"github.com/certimate-go/certimate/internal/domain"
	"github.com/certimate-go/certimate/internal/providerschema"
)

var nodeFields = map[domain.WorkflowNodeType]string{
	domain.WorkflowNodeTypeBizApply:   "domains ipaddrs contactEmail provider providerAccessId caProvider caProviderAccessId keyContent keyAlgorithm validityLifetime preferredChain acmeProfile nameservers dnsPropagationWait dnsPropagationTimeout dnsPropagationPollingInterval dnsTTL httpDelayWait disableFollowCNAME disableARI disableCommonName skipBeforeExpiryDays",
	domain.WorkflowNodeTypeBizDeploy:  "provider providerAccessId skipOnLastSucceeded",
	domain.WorkflowNodeTypeBizNotify:  "provider providerAccessId subject message skipOnAllPrevSkipped",
	domain.WorkflowNodeTypeBizPurge:   "provider providerAccessId expiredDays",
	domain.WorkflowNodeTypeBizMonitor: "host port domain requestPath",
	domain.WorkflowNodeTypeBizUpload:  "certificate privateKey certificateUrlSkipTlsVerify privateKeyUrlSkipTlsVerify",
	domain.WorkflowNodeTypeDelay:      "wait",
	domain.WorkflowNodeTypeStart:      "triggerCron",
}

var categories = map[domain.WorkflowNodeType]providerschema.Category{
	domain.WorkflowNodeTypeBizApply:  providerschema.CategoryApply,
	domain.WorkflowNodeTypeBizDeploy: providerschema.CategoryDeploy,
	domain.WorkflowNodeTypeBizNotify: providerschema.CategoryNotify,
	domain.WorkflowNodeTypeBizPurge:  providerschema.CategoryPurge,
}

var identifier = regexp.MustCompile(`^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$`)

func validKey(key string) bool {
	return identifier.MatchString(key) && key != "constructor" && key != "prototype"
}

func (s *WorkflowTemplateService) schema(ctx context.Context, node *domain.WorkflowNode) *providerschema.Envelope {
	provider, _ := node.Data.Config["provider"].(string)
	cat := categories[node.Type]
	if provider == "" || cat == "" {
		return nil
	}
	if node.Type == domain.WorkflowNodeTypeBizApply && node.Data.Config["challengeType"] == "dns-01" {
		canonical, _, err := certifiers.ACMEDns01Registries.Lookup(domain.ACMEDns01ProviderType(provider))
		if err != nil {
			return nil
		}
		provider = string(canonical)
	}
	schema, err := s.providerSchemaSvc.GetByProviderType(ctx, provider, cat)
	if err != nil || schema == nil || schema.SchemaVersion != providerschema.SchemaVersion {
		return nil
	}
	return schema
}

func allowedOption(env *providerschema.Envelope, key string) bool {
	return validKey(key) && findColumn(env, key) != nil
}

func secretOption(env *providerschema.Envelope, key string) bool {
	col := findColumn(env, key)
	return col != nil && (col.Secret || col.ValueType == providerschema.ValueTypeSecret)
}

func options(c domain.WorkflowNodeConfig) map[string]any {
	opts, _ := c["providerConfig"].(map[string]any)
	return opts
}

func dependencyFields(field string) []string {
	switch field {
	case "provider":
		return []string{"provider", "providerAccessId", "providerConfig"}
	case "caProvider":
		return []string{"caProvider", "caProviderAccessId", "caProviderConfig"}
	default:
		return []string{field}
	}
}

type boundFields map[string]bool

func (s *WorkflowTemplateService) prepare(ctx context.Context, t *domain.WorkflowTemplate, values map[string]any, instantiate bool) error {
	nodes := map[string]*domain.WorkflowNode{}
	bound := map[string]boundFields{}
	schemas := map[string]*providerschema.Envelope{}
	var walk func([]*domain.WorkflowNode) error
	walk = func(list []*domain.WorkflowNode) error {
		for _, n := range list {
			if n == nil || !validKey(n.Id) || nodes[n.Id] != nil {
				return fmt.Errorf("invalid or duplicate node ID")
			}
			nodes[n.Id] = n
			if n.Data.Config == nil {
				n.Data.Config = domain.WorkflowNodeConfig{}
			}
			bound[n.Id] = boundFields{}
			schemas[n.Id] = s.schema(ctx, n)
			if err := walk(n.Blocks); err != nil {
				return err
			}
		}
		return nil
	}
	if err := walk(t.Graph.Nodes); err != nil {
		return err
	}
	if err := t.Graph.Verify(); err != nil {
		return err
	}
	ids := map[string]bool{}
	for _, p := range t.Params {
		if !validKey(p.Id) || ids[p.Id] || strings.TrimSpace(p.Title) == "" || len(p.Bindings) == 0 {
			return fmt.Errorf("invalid or duplicate parameter %q", p.Id)
		}
		ids[p.Id] = true
		for _, b := range p.Bindings {
			n := nodes[b.NodeId]
			if n == nil {
				return fmt.Errorf("%s: unknown node", p.Title)
			}
			f := b.Field
			fields := bound[n.Id]
			key, nested := strings.CutPrefix(f, "providerConfig.")
			if nested && !allowedOption(schemas[n.Id], key) || !nested && !slices.Contains(strings.Fields(nodeFields[n.Type]), f) {
				return fmt.Errorf("%s: unsupported field %q", p.Title, f)
			}
			if fields[f] {
				return fmt.Errorf("%s: duplicate binding %q", p.Title, f)
			}
			fields[f] = true
			if p.DefaultValue != nil && (!validValue(f, schemas[n.Id], p.DefaultValue) || nested && secretOption(schemas[n.Id], key) || f == "keyContent" || f == "privateKey" || f == "provider" || f == "caProvider") {
				return fmt.Errorf("%s: invalid or disallowed default value", p.Title)
			}
			if nested {
				delete(options(n.Data.Config), key)
			} else {
				for _, k := range dependencyFields(f) {
					delete(n.Data.Config, k)
				}
			}
		}
	}
	for id := range values {
		if !ids[id] {
			return fmt.Errorf("unknown parameter %q", id)
		}
	}
	for id, fields := range bound {
		for key := range fields {
			if fields["provider"] && (key == "providerAccessId" || strings.HasPrefix(key, "providerConfig.")) || fields["caProvider"] && key == "caProviderAccessId" {
				return fmt.Errorf("conflicting provider binding on node %s", id)
			}
		}
		n := nodes[id]
		if n.Data.Config["identifier"] == "ip" && fields["domains"] || fields["ipaddrs"] && n.Data.Config["identifier"] != "ip" {
			return fmt.Errorf("incompatible identifier on node %s", id)
		}
		if fields["providerAccessId"] && n.Data.Config["provider"] == "local" {
			return fmt.Errorf("%s: local provider does not accept credentials", id)
		}
		if err := checkSecrets(n, schemas[id]); err != nil {
			return err
		}
	}
	if instantiate {
		if err := s.apply(ctx, t.Params, values, nodes, schemas); err != nil {
			return err
		}
	}
	for id, n := range nodes {
		pending := bound[id]
		if instantiate {
			pending = nil
		}
		if err := s.validateNode(ctx, n, pending, schemas[id], nodes); err != nil {
			return fmt.Errorf("%s (%s): %w", n.Data.Name, id, err)
		}
	}
	return nil
}

func checkSecrets(n *domain.WorkflowNode, env *providerschema.Envelope) error {
	c := n.Data.Config
	if !isEmptyValue(c["keyContent"]) || n.Type == domain.WorkflowNodeTypeBizUpload && !isEmptyValue(c["privateKey"]) {
		return fmt.Errorf("%s: bind private keys as parameters", n.Id)
	}
	for key, v := range options(c) {
		if !isEmptyValue(v) && secretOption(env, key) {
			return fmt.Errorf("%s: bind %s as a parameter", n.Id, key)
		}
	}
	return nil
}
