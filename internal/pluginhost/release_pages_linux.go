package pluginhost

import "golang.org/x/sys/unix"

// The kernel may keep an entire plugin in the host's cgroup after bootstrap.
// Reclaim is advisory and must never affect plugin availability.
func releasePluginPages(path string) {
	fd, err := unix.Open(path, unix.O_RDONLY|unix.O_CLOEXEC|unix.O_NONBLOCK|unix.O_NOCTTY, 0)
	if err != nil {
		return
	}
	defer unix.Close(fd)

	var stat unix.Stat_t
	if err := unix.Fstat(fd, &stat); err != nil || stat.Mode&unix.S_IFMT != unix.S_IFREG {
		return
	}
	// Newly installed binaries and runtime snapshots can still have dirty pages.
	_ = unix.Fdatasync(fd)
	_ = unix.Fadvise(fd, 0, 0, unix.FADV_DONTNEED)
}
