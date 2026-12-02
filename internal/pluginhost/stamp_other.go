//go:build !linux && !darwin

package pluginhost

import "io/fs"

func pluginChangeTime(fs.FileInfo) int64 {
	return 0
}
