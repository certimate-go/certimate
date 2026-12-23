// Package filepath 保留原有的远端路径接口。
//
// Deprecated: 请使用 github.com/certimate-go/certimate/pkg/utils/remotepath。
package filepath

import "github.com/certimate-go/certimate/pkg/utils/remotepath"

// Deprecated: 请使用 [remotepath.Dir]。
func Dir(path string) string {
	return remotepath.Dir(path)
}

// Deprecated: 请使用 [remotepath.Join]。
func Join(elem ...string) string {
	return remotepath.Join(elem...)
}
