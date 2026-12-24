package workflowtemplate

import (
	"context"
	"encoding/json"
	"fmt"
	"maps"
	"testing"

	"github.com/certimate-go/certimate/internal/certmgmt/deployers"
	"github.com/certimate-go/certimate/internal/domain"
	"github.com/certimate-go/certimate/internal/providerschema"
	"github.com/certimate-go/certimate/internal/repository"
)

func buildTestGraph() *domain.WorkflowGraph {
	return &domain.WorkflowGraph{
		Nodes: []*domain.WorkflowNode{
			{Id: "start1", Type: domain.WorkflowNodeTypeStart, Data: domain.WorkflowNodeData{Name: "start"}},
			{
				Id:   "apply1",
				Type: domain.WorkflowNodeTypeBizApply,
				Data: domain.WorkflowNodeData{Name: "apply", Config: domain.WorkflowNodeConfig{"identifier": "domain", "domains": "old.example.com", "keySource": "auto", "keyAlgorithm": "EC384", "contactEmail": "ops@example.org", "challengeType": "dns-01", "provider": "aliyun-dns", "providerAccessId": "old", "providerConfig": map[string]any{"old": "config"}}},
			},
			{
				Id:   "deploy1",
				Type: domain.WorkflowNodeTypeBizDeploy,
				Data: domain.WorkflowNodeData{Name: "deploy", Config: domain.WorkflowNodeConfig{"certificateOutputNodeId": "apply1", "provider": "ssh", "providerAccessId": "old", "providerConfig": map[string]any{"fileFormat": "PEM", "filePathForKey": "/tmp/old", "postCommand": "nginx -s reload"}}},
			},
			{Id: "end1", Type: domain.WorkflowNodeTypeEnd, Data: domain.WorkflowNodeData{Name: "end"}},
		},
	}
}

func TestIsValidDomainName(t *testing.T) {
	testcases := []struct {
		value         string
		allowWildcard bool
		expected      bool
	}{
		{"example.com", false, true},
		{"a-b.example.com", false, true},
		{"*.example.com", true, true},
		{"*.example.com", false, false},
		{"https://example.com", false, false},
		{"-abc.example.com", false, false},
		{"abc-.example.com", false, false},
		{"ex ample.com", false, false},
		{"", false, false},
		{"a..b.com", false, false},
	}
	for _, tc := range testcases {
		if got := isValidDomainName(tc.value, tc.allowWildcard); got != tc.expected {
			t.Errorf("isValidDomainName(%q, %v) = %v, expected %v", tc.value, tc.allowWildcard, got, tc.expected)
		}
	}
}

func buildTestEnvelope() *providerschema.Envelope {
	return &providerschema.Envelope{
		SchemaVersion: "form/v1",
		Provider:      "aliyun-cdn",
		Category:      providerschema.CategoryDeploy,
		Schema: providerschema.EnvelopeSchema{
			Columns: []providerschema.Column{
				{Name: "region", ValueType: providerschema.ValueTypeText},
				{
					Name:      "domainMatchPattern",
					ValueType: providerschema.ValueTypeSelect,
					Required:  true,
					Default:   "exact",
					Secret:    false,
					Options:   []providerschema.Option{{Value: "exact"}, {Value: "wildcard"}, {Value: "certsan"}},
				},
				{
					Name:         "domain",
					ValueType:    providerschema.ValueTypeText,
					RequiredWhen: []providerschema.Condition{{Field: "domainMatchPattern", Op: providerschema.OpIn, Values: []string{"exact", "wildcard"}}},
					ValidateWhen: []providerschema.ValidationRule{
						{
							Condition: providerschema.Condition{Field: "domainMatchPattern", Op: providerschema.OpIn, Values: []string{"exact", "wildcard"}},
							Name:      providerschema.ValidatorDomain,
							Params:    map[string]any{"allowWildcard": true},
						},
					},
				},
				{
					Name:        "accelerateDomain",
					ValueType:   providerschema.ValueTypeText,
					Required:    true,
					VisibleWhen: []providerschema.Condition{{Field: "mode", Op: providerschema.OpEquals, Values: []string{"accelerated"}}},
				},
				{Name: "secretToken", ValueType: providerschema.ValueTypeText, Secret: true},
			},
		},
	}
}

func TestValidateProviderConfig(t *testing.T) {
	envelope := buildTestEnvelope()

	if err := validateProviderConfig(envelope, map[string]any{"region": "cn", "domainMatchPattern": "wildcard", "domain": "*.ok.example.com"}, nil); err != nil {
		t.Errorf("expected valid config to pass, got %v", err)
	}

	if err := validateProviderConfig(envelope, map[string]any{"region": "cn", "domainMatchPattern": "wildcard", "domain": "https://bad"}, nil); err == nil {
		t.Errorf("expected invalid domain to fail")
	}

	if err := validateProviderConfig(envelope, map[string]any{"region": "cn", "domainMatchPattern": "exact"}, nil); err == nil {
		t.Errorf("expected missing required conditional domain to fail")
	}

	if err := validateProviderConfig(envelope, map[string]any{"region": "cn", "domainMatchPattern": "bogus", "domain": "x.com"}, nil); err == nil {
		t.Errorf("expected disallowed select option to fail")
	}

	if err := validateProviderConfig(envelope, map[string]any{"region": "cn", "domainMatchPattern": "certsan"}, nil); err != nil {
		t.Errorf("expected certsan branch without domain to pass, got %v", err)
	}

	if err := validateProviderConfig(envelope, map[string]any{"region": "cn", "domainMatchPattern": "exact", "mode": "plain"}, nil); err == nil {
		t.Errorf("expected hidden required column to be skipped only when invisible; this config should fail on missing domain")
	}

	if err := validateProviderConfig(envelope, map[string]any{"region": "cn", "domainMatchPattern": "exact", "domain": "x.com", "mode": "plain", "accelerateDomain": ""}, nil); err != nil {
		t.Errorf("expected invisible required column to be skipped, got %v", err)
	}

	if err := validateProviderConfig(envelope, map[string]any{"region": "cn", "domainMatchPattern": "exact", "domain": "x.com", "secretToken": "should-not-be-required-but-may-exist"}, nil); err != nil {
		t.Errorf("expected non-required secret field to pass, got %v", err)
	}
}

type accesses map[string]*domain.Access

func (a accesses) GetById(_ context.Context, id string) (*domain.Access, error) {
	if access := a[id]; access != nil {
		return access, nil
	}
	return nil, fmt.Errorf("missing access")
}

func param(id, node, field string) domain.WorkflowTemplateParam {
	return domain.WorkflowTemplateParam{Id: id, Title: id, Required: true, Bindings: []domain.WorkflowTemplateBinding{{NodeId: node, Field: field}}}
}

func fixture() (*WorkflowTemplateService, *domain.WorkflowTemplate) {
	svc := NewWorkflowTemplateService(nil, nil, accesses{
		"server": {Provider: "ssh"}, "mail": {Provider: "email", Reserve: "notif"}, "dns": {Provider: "cloudflare"}, "cloud": {Provider: "aliyun"},
	}, providerschema.NewProviderSchemaService(repository.NewProviderSchemaRepository()))
	graph := buildTestGraph()
	graph.Nodes = append(graph.Nodes[:3], &domain.WorkflowNode{Id: "branch", Type: domain.WorkflowNodeTypeCatchBlock, Blocks: []*domain.WorkflowNode{
		{Id: "notify", Type: domain.WorkflowNodeTypeBizNotify, Data: domain.WorkflowNodeData{Config: domain.WorkflowNodeConfig{"provider": "email", "providerAccessId": "mail", "subject": "Failed"}}},
	}}, graph.Nodes[3])
	params := []domain.WorkflowTemplateParam{
		param("domains", "apply1", "domains"), param("dns", "apply1", "provider"), param("server", "deploy1", "providerAccessId"), param("key", "deploy1", "providerConfig.filePathForKey"),
		param("body", "notify", "message"), param("email", "notify", "providerConfig.receiverAddress"),
	}
	params[4].DefaultValue = "Alert"
	return svc, &domain.WorkflowTemplate{Graph: graph, Params: params}
}

func TestTemplateFieldBindings(t *testing.T) {
	svc, template := fixture()
	if err := svc.prepare(t.Context(), template, nil, false); err != nil {
		t.Fatal(err)
	}
	apply := template.Graph.Nodes[1].Data.Config
	ssh := template.Graph.Nodes[2].Data.Config
	if apply["domains"] != nil || apply["provider"] != nil || apply["providerAccessId"] != nil || apply["providerConfig"] != nil || options(ssh)["filePathForKey"] != nil || ssh["providerAccessId"] != nil {
		t.Fatal("bound values leaked into template")
	}
	if options(ssh)["postCommand"] != "nginx -s reload" {
		t.Fatal("lost fixed SSH options")
	}
	data, err := json.Marshal(template)
	if err != nil {
		t.Fatal(err)
	}
	values := map[string]any{"domains": "*.example.org; example.org", "dns": map[string]any{"provider": "cloudflare", "providerAccessId": "dns"}, "server": "server", "key": "/etc/tls/example.key", "email": "ops@example.org"}
	for _, test := range []struct {
		key   string
		value any
	}{
		{"server", "dns"}, {"key", ""}, {"key", map[string]any{}}, {"key", true}, {"email", 42}, {"email", "invalid"}, {"domains", "a b"}, {"unknown", "x"}, {"dns", map[string]any{"provider": "cloudflare", "providerAccessId": "server"}},
	} {
		var copy domain.WorkflowTemplate
		if err := json.Unmarshal(data, &copy); err != nil {
			t.Fatal(err)
		}
		v := maps.Clone(values)
		v[test.key] = test.value
		if err := svc.prepare(t.Context(), &copy, v, true); err == nil {
			t.Errorf("accepted invalid %s", test.key)
		}
	}
	if err := svc.prepare(t.Context(), template, values, true); err != nil {
		t.Fatal(err)
	}
	notify, _ := template.Graph.GetNodeById("notify")
	if notify.Data.Config["message"] != "Alert" || options(notify.Data.Config)["receiverAddress"] != "ops@example.org" || apply["domains"] != "*.example.org;example.org" || apply["provider"] != "cloudflare" || options(ssh)["filePathForKey"] != values["key"] {
		t.Fatal("missing or incorrect instance values")
	}
}

func TestRejectUnsafeBindings(t *testing.T) {
	for _, extra := range []domain.WorkflowTemplateParam{
		param("field", "deploy1", "providerConfig.__proto__"), param("path", "deploy1", "providerConfig.filePathForKey.extra"),
		param("foreign", "deploy1", "providerConfig.receiverAddress"), param("unknown", "missing", "domains"), param("dup", "apply1", "domains"),
		param("conflict", "apply1", "providerAccessId"), param("graph", "deploy1", "certificateOutputNodeId"),
	} {
		svc, template := fixture()
		template.Params = append(template.Params, extra)
		if err := svc.prepare(t.Context(), template, nil, false); err == nil {
			t.Errorf("accepted %s", extra.Id)
		}
	}
	svc, template := fixture()
	options(template.Graph.Nodes[2].Data.Config)["pfxPassword"] = "secret"
	if err := svc.prepare(t.Context(), template, nil, false); err == nil {
		t.Fatal("accepted secret in template graph")
	}
}

func TestRejectInvalidDefaults(t *testing.T) {
	for _, tc := range []struct {
		field string
		value any
	}{
		{"providerConfig.filePathForCrt", true}, {"providerConfig.filePathForCrt", map[string]any{"untrusted": "object"}}, {"providerConfig.useSCP", "invalid"}, {"providerConfig.pfxPassword", "secret"},
	} {
		svc, template := fixture()
		p := param("badDefault", "deploy1", tc.field)
		p.DefaultValue = tc.value
		template.Params = append(template.Params, p)
		if err := svc.prepare(t.Context(), template, nil, false); err == nil {
			t.Errorf("accepted invalid default for %s", tc.field)
		}
	}
}

func TestSharedBindingAndConditionalDomain(t *testing.T) {
	svc, template := fixture()
	cdn := &domain.WorkflowNode{Id: "cdn", Type: domain.WorkflowNodeTypeBizDeploy, Data: domain.WorkflowNodeData{Config: domain.WorkflowNodeConfig{"provider": "aliyun-cdn", "certificateOutputNodeId": "apply1", "providerAccessId": "cloud"}}}
	template.Graph.Nodes[3].Blocks = append(template.Graph.Nodes[3].Blocks, cdn)
	template.Params[5].Bindings = append(template.Params[5].Bindings, domain.WorkflowTemplateBinding{NodeId: "apply1", Field: "contactEmail"})
	template.Params = append(template.Params, param("domain", "cdn", "providerConfig.domain"), param("mode", "cdn", "providerConfig.domainMatchPattern"))
	if err := svc.prepare(t.Context(), template, nil, false); err != nil {
		t.Fatal(err)
	}
	v := map[string]any{"domains": "example.org", "dns": map[string]any{"provider": "cloudflare", "providerAccessId": "dns"}, "server": "server", "key": "path", "email": "alerts@example.org", "mode": "certsan"}
	if err := svc.prepare(t.Context(), template, v, true); err != nil {
		t.Fatal(err)
	}
	if _, ok := options(cdn.Data.Config)["domain"]; ok || template.Graph.Nodes[1].Data.Config["contactEmail"] != v["email"] {
		t.Fatal("unexpected CDN domain or missing shared value")
	}
}

func TestTemplateFollowsInstalledPluginSchema(t *testing.T) {
	const owner = "template-test"
	const name = "ssh-fixture"
	if err := deployers.Registries.SetOwned(name, owner, nil); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		deployers.Registries.RemoveOwned(name, owner)
		providerschema.Envelopes.ReplaceOwner(owner, nil)
	})
	install := func(column string) {
		providerschema.Envelopes.ReplaceOwner(owner, []*providerschema.Envelope{
			{Provider: name, Category: providerschema.CategoryAccess, SchemaVersion: providerschema.SchemaVersion, Schema: providerschema.EnvelopeSchema{Columns: []providerschema.Column{{Name: "accessToken", ValueType: providerschema.ValueTypeSecret}}}},
			{Provider: name, Category: providerschema.CategoryDeploy, SchemaVersion: providerschema.SchemaVersion, Schema: providerschema.EnvelopeSchema{Columns: []providerschema.Column{{Name: column, ValueType: providerschema.ValueTypeText, Required: true, ValidateWhen: []providerschema.ValidationRule{{Name: providerschema.ValidatorRegex, Params: map[string]any{"pattern": "^resource-[0-9]+$"}}}}}}},
		})
	}
	prepare := func(field string, value any) error {
		svc, tpl := fixture()
		config := tpl.Graph.Nodes[2].Data.Config
		config["provider"] = name
		delete(config, "providerConfig")
		tpl.Params[3] = param("key", "deploy1", "providerConfig."+field)
		if err := svc.prepare(t.Context(), tpl, nil, false); err != nil {
			return err
		}
		return svc.prepare(t.Context(), tpl, map[string]any{
			"key": value, "domains": "example.org", "dns": map[string]any{"provider": "cloudflare", "providerAccessId": "dns"}, "server": "server", "email": "ops@example.org",
		}, true)
	}
	install("target")
	if err := prepare("target", "resource-41"); err != nil {
		t.Fatal(err)
	}
	if err := prepare("target", "bad-id"); err == nil {
		t.Fatal("ignored validation from plugin")
	}
	if err := prepare("accessToken", "resource-42"); err == nil {
		t.Fatal("accepted access field as deployment setting")
	}
	install("destination")
	if err := prepare("target", "resource-41"); err == nil {
		t.Fatal("accepted removed plugin field")
	}
	if err := prepare("destination", "resource-42"); err != nil {
		t.Fatal(err)
	}
	providerschema.Envelopes.ReplaceOwner(owner, nil)
	if err := prepare("destination", "resource-42"); err == nil {
		t.Fatal("accepted missing plugin schema")
	}
}
