package deployers

import (
	"slices"
	"testing"

	"github.com/certimate-go/certimate/internal/domain"
	"github.com/certimate-go/certimate/internal/providerschema"
)

func TestAliyunCDNFormSchema(t *testing.T) {
	schema, err := providerschema.Registries.Get(string(domain.DeploymentProviderTypeAliyunCDN), providerschema.CategoryDeploy)
	if err != nil {
		t.Fatalf("aliyun-cdn schema not registered: %v", err)
	}
	env := providerschema.Emit(schema)

	got := fieldNames(env)
	want := []string{"region", "domainMatchPattern", "domain"}
	if !slices.Equal(got, want) {
		t.Fatalf("field order/names = %v, want %v", got, want)
	}

	region := env.Schema.Columns[0]
	if region.ValueType != providerschema.ValueTypeAutocomplete || len(region.Options) != 2 || !region.TooltipHtml {
		t.Fatalf("region column not as expected: %+v", region)
	}

	dmp := env.Schema.Columns[1]
	if dmp.ValueType != providerschema.ValueTypeRadio || len(dmp.Options) != 3 || dmp.Default != "exact" || !dmp.Required {
		t.Fatalf("domainMatchPattern column not as expected: %+v", dmp)
	}

	domain := env.Schema.Columns[2]
	if len(domain.VisibleWhen) != 1 || domain.VisibleWhen[0].Op != providerschema.OpNotIn {
		t.Fatalf("domain visibleWhen not as expected: %+v", domain.VisibleWhen)
	}
	if len(domain.RequiredWhen) != 1 || domain.RequiredWhen[0].Op != providerschema.OpIn {
		t.Fatalf("domain requiredWhen not as expected: %+v", domain.RequiredWhen)
	}
	if len(domain.ValidateWhen) != 1 || domain.ValidateWhen[0].Name != providerschema.ValidatorDomain {
		t.Fatalf("domain validateWhen not as expected: %+v", domain.ValidateWhen)
	}
	if allow, _ := domain.ValidateWhen[0].Params["allowWildcard"].(bool); !allow {
		t.Fatalf("domain validator should allow wildcards: %+v", domain.ValidateWhen[0].Params)
	}
}

func fieldNames(env *providerschema.Envelope) []string {
	out := make([]string, len(env.Schema.Columns))
	for i, c := range env.Schema.Columns {
		out[i] = c.Name
	}
	return out
}
