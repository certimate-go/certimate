package deployers

import (
	"go/ast"
	"go/parser"
	"go/token"
	"strings"
	"testing"

	"github.com/certimate-go/certimate/internal/domain"
	"github.com/certimate-go/certimate/internal/providerschema"
)

func TestDeploymentSchemaFields(t *testing.T) {
	for name := range Registries.(*registry[domain.DeploymentProviderType]).factories {
		t.Run(string(name), func(t *testing.T) {
			schema, err := providerschema.Registries.Get(string(name), providerschema.CategoryDeploy)
			if err != nil {
				t.Fatal(err)
			}
			filename := "sp_" + strings.ReplaceAll(string(name), "-", "_") + ".go"
			keys, err := extendedConfigKeys(filename)
			if err != nil {
				t.Fatal(err)
			}
			for _, field := range schema.Fields {
				if _, ok := keys[field.Name]; !ok {
					t.Errorf("schema field %q is not read by %s", field.Name, filename)
				}
				delete(keys, field.Name)
			}
			for name := range keys {
				t.Errorf("%s reads provider option %q with no matching field", filename, name)
			}
		})
	}
}

func extendedConfigKeys(filename string) (map[string]struct{}, error) {
	fset := token.NewFileSet()
	file, err := parser.ParseFile(fset, filename, nil, parser.ParseComments)
	if err != nil {
		return nil, err
	}
	keys := make(map[string]struct{})
	ast.Inspect(file, func(n ast.Node) bool {
		call, ok := n.(*ast.CallExpr)
		if !ok {
			return true
		}
		sel, ok := call.Fun.(*ast.SelectorExpr)
		if !ok {
			return true
		}
		pkg, ok := sel.X.(*ast.Ident)
		if !ok || pkg.Name != "xmaps" {
			return true
		}
		if len(call.Args) < 2 {
			return true
		}
		src, ok := call.Args[0].(*ast.SelectorExpr)
		if !ok {
			return true
		}
		if src.Sel == nil || src.Sel.Name != "ProviderExtendedConfig" {
			return true
		}
		lit, ok := call.Args[1].(*ast.BasicLit)
		if !ok || lit.Kind != token.STRING {
			return true
		}
		keys[strings.Trim(lit.Value, `"`)] = struct{}{}
		return true
	})
	return keys, nil
}
