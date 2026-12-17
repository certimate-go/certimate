package main

import (
	"go/ast"
	"go/parser"
	"go/token"
	"slices"
	"testing"
)

func TestConventions(t *testing.T) {
	fset := token.NewFileSet()
	var files []*ast.File
	for _, src := range []string{
		`package ssh
		type HostKeyStore interface { LoadOrStoreHostKey() }
		type KeyStore interface { Save() }
		type HostKeyRepository interface { LoadOrStoreHostKey() }`,
		`package repository
		type SSHHostKeyStore struct{}
		type AccessRepository struct{}
		type PluginMarketSync struct { ETag string }
		type PluginMarketCache struct{}
		type PluginMarketSourceRepository struct{}
		type PluginRegistrationCacheRepository struct{}
		type helper struct{}`,
		`package repository
		func (*PluginMarketCache) Load() {}
		func (*PluginMarketSourceRepository) List() {}
		func (*PluginRegistrationCacheRepository) Save() {}`,
		`package pluginhost
		type marketCache interface { Load() }
		type marketSourceStore interface { List() }
		type RegistrationCache interface { Save() }
		type marketSourceRepository interface { List() }
		type otherCache interface { Load() }`,
		`package service
		type accessRepo interface { Get() }
		type accessRepository interface { Get() }`,
		`package domain
		type WorkflowNodeConfig map[string]any
		type Flags map[string]bool
		func (f Flags) AsFlag() bool { return f["ready"] == true }
		func (c WorkflowNodeConfig) AsUpload() {
			_ = c["cert"] == true
			_ = false != c["key"]
			name, _ := c["name"].(string)
			_ = c["port"].(int32)
			_ = xmaps.GetBool(c, "cert")
			_ = c["expression"]
			if flag, ok := c["strict"].(bool); ok { _ = flag }
			var port, ok = c["port"].(int)
			c["name"] = name
		}`,
	} {
		file, err := parser.ParseFile(fset, "", src, parser.SkipObjectResolution)
		if err != nil {
			t.Fatal(err)
		}
		files = append(files, file)
	}

	var got []string
	check(files, func(_ ast.Node, message string) { got = append(got, message) })
	want := []string{
		"rename SSHHostKeyStore to SSHHostKeyRepository",
		"rename PluginMarketCache to PluginMarketCacheRepository",
		"rename HostKeyStore to HostKeyRepository",
		"rename marketCache to marketCacheRepository",
		"rename marketSourceStore to marketSourceRepository",
		"rename RegistrationCache to RegistrationCacheRepository",
		"rename accessRepo to accessRepository",
		"use xmaps.GetBool for boolean configuration values",
		"use xmaps.GetBool for boolean configuration values",
		"use xmaps.GetString for configuration values",
		"use xmaps.GetInt32 for configuration values",
	}
	if !slices.Equal(got, want) {
		t.Fatalf("got %q, want %q", got, want)
	}
}
