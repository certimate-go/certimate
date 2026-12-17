// Command golint checks Certimate's repository names and configuration readers.
package main

import (
	"fmt"
	"go/ast"
	"go/parser"
	"go/token"
	"io/fs"
	"os"
	"path/filepath"
	"strings"
)

func main() {
	fset := token.NewFileSet()
	var files []*ast.File
	failed := false
	report := func(node ast.Node, message string) {
		fmt.Fprintf(os.Stderr, "%s: %s\n", fset.Position(node.Pos()), message)
		failed = true
	}
	err := filepath.WalkDir("internal", func(path string, entry fs.DirEntry, err error) error {
		if err != nil || entry.IsDir() || !strings.HasSuffix(path, ".go") || strings.HasSuffix(path, "_test.go") {
			return err
		}
		file, err := parser.ParseFile(fset, path, nil, parser.ParseComments|parser.SkipObjectResolution)
		if err != nil {
			return err
		}
		if !ast.IsGenerated(file) {
			files = append(files, file)
		}
		return nil
	})
	if err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
	check(files, report)
	if failed {
		os.Exit(1)
	}
}

func check(files []*ast.File, report func(ast.Node, string)) {
	// A repository package can also export plain data returned by its methods.
	receivers := make(map[string]bool)
	for _, file := range files {
		if file.Name.Name != "repository" {
			continue
		}
		for _, decl := range file.Decls {
			fn, ok := decl.(*ast.FuncDecl)
			if !ok || fn.Recv == nil || !fn.Name.IsExported() {
				continue
			}
			recv := fn.Recv.List[0].Type
			if ptr, ok := recv.(*ast.StarExpr); ok {
				recv = ptr.X
			}
			receivers[ident(recv)] = true
		}
	}

	repositories := make(map[string]bool)
	configMaps := make(map[string]bool)
	for _, file := range files {
		pkg := file.Name.Name
		if pkg != "repository" && pkg != "domain" {
			continue
		}
		for node := range ast.Preorder(file) {
			spec, ok := node.(*ast.TypeSpec)
			if !ok || spec.Assign.IsValid() {
				continue
			}
			name := spec.Name.Name
			switch t := spec.Type.(type) {
			case *ast.StructType:
				if pkg == "repository" && spec.Name.IsExported() {
					stem := repositoryStem(name)
					if stem == name && !receivers[name] {
						continue
					}
					if name != stem+"Repository" {
						report(spec.Name, "rename "+name+" to "+stem+"Repository")
					}
					repositories[strings.ToLower(stem)] = true
				}
			case *ast.MapType:
				if pkg == "domain" && ident(t.Key) == "string" && ident(t.Value) == "any" {
					configMaps[name] = true
				}
			}
		}
	}

	for _, file := range files {
		for node := range ast.Preorder(file) {
			switch n := node.(type) {
			case *ast.TypeSpec:
				if _, ok := n.Type.(*ast.InterfaceType); !ok || n.Assign.IsValid() {
					continue
				}
				name := n.Name.Name
				stem := repositoryStem(name)
				if strings.HasSuffix(name, "Repository") {
					continue
				}
				// A package can supply a prefix, e.g. ssh.HostKeyRepository
				// or pluginhost.marketCacheRepository.
				for repo := range repositories {
					prefix, match := strings.CutSuffix(repo, strings.ToLower(stem))
					if match && strings.HasPrefix(file.Name.Name, prefix) {
						report(n.Name, "rename "+name+" to "+stem+"Repository")
						break
					}
				}
			case *ast.FuncDecl:
				if file.Name.Name != "domain" || n.Recv == nil || n.Body == nil || !strings.HasPrefix(n.Name.Name, "As") {
					continue
				}
				recv := n.Recv.List[0]
				if len(recv.Names) == 1 && configMaps[ident(recv.Type)] {
					checkConfigReads(n, recv.Names[0].Name, report)
				}
			}
		}
	}
}

func ident(expr ast.Expr) string {
	if id, ok := ast.Unparen(expr).(*ast.Ident); ok {
		return id.Name
	}
	return ""
}

func repositoryStem(name string) string {
	for _, suffix := range []string{"Repository", "Store", "Repo"} {
		if stem, ok := strings.CutSuffix(name, suffix); ok {
			return stem
		}
	}
	return name
}

var getters = map[string]string{
	"bool": "GetBool", "string": "GetString", "int": "GetInt", "int32": "GetInt32", "int64": "GetInt64",
}

func checkConfigReads(fn *ast.FuncDecl, receiver string, report func(ast.Node, string)) {
	isField := func(expr ast.Expr) bool {
		index, ok := ast.Unparen(expr).(*ast.IndexExpr)
		return ok && ident(index.X) == receiver
	}
	ast.PreorderStack(fn.Body, nil, func(node ast.Node, stack []ast.Node) bool {
		switch n := node.(type) {
		case *ast.BinaryExpr:
			if n.Op != token.EQL && n.Op != token.NEQ {
				return true
			}
			field, value := n.X, n.Y
			if !isField(field) {
				field, value = value, field
			}
			if v := ident(value); isField(field) && (v == "true" || v == "false") {
				report(n, "use xmaps.GetBool for boolean configuration values")
			}
		case *ast.TypeAssertExpr:
			getter := getters[ident(n.Type)]
			if getter == "" || !isField(n.X) {
				return true
			}
			// Keep checks that distinguish absent or invalid input from a zero value.
			switch parent := stack[len(stack)-1].(type) {
			case *ast.AssignStmt:
				if len(parent.Lhs) == 2 && ident(parent.Lhs[1]) != "_" {
					return true
				}
			case *ast.ValueSpec:
				if len(parent.Names) == 2 && parent.Names[1].Name != "_" {
					return true
				}
			}
			report(n, "use xmaps."+getter+" for configuration values")
		}
		return true
	})
}
