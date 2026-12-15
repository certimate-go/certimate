//go:build !linux && !darwin

package pluginhost

import "io/fs"

func pluginFileIdentity(fs.FileInfo) fileIdentity {
	return fileIdentity{}
}
