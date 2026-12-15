package pluginhost

import (
	"io/fs"
	"syscall"
)

func pluginFileIdentity(info fs.FileInfo) fileIdentity {
	if stat, ok := info.Sys().(*syscall.Stat_t); ok {
		return fileIdentity{device: uint64(stat.Dev), inode: uint64(stat.Ino), changed: stat.Ctimespec.Nano()}
	}
	return fileIdentity{}
}
