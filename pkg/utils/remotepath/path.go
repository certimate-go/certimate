// Package remotepath 处理远端 Unix、Windows 盘符和 UNC 路径，不依赖本机操作系统。
// 两种分隔符均可用于拆分路径。输出沿用输入中最先出现的分隔符，缺省为 /。
package remotepath

import (
	"path"
	"strings"
)

const separators = `/\`

// VolumeName 返回盘符（如 C:）或 UNC 共享名（如 \\server\share），保留原始分隔符。
func VolumeName(p string) string {
	if len(p) >= 2 && p[1] == ':' && (('A' <= p[0] && p[0] <= 'Z') || ('a' <= p[0] && p[0] <= 'z')) {
		return p[:2]
	}

	if !strings.HasPrefix(p, `\\`) && !strings.HasPrefix(p, "//") {
		return ""
	}
	hostLen := strings.IndexAny(p[2:], separators)
	if hostLen <= 0 {
		return ""
	}
	shareStart := 2 + hostLen + 1
	share := p[shareStart:]
	if i := strings.IndexAny(share, separators); i >= 0 {
		share = share[:i]
	}
	if share == "" || share == "." || share == ".." {
		return ""
	}
	return p[:shareStart+len(share)]
}

// IsAbs 判断路径是否以根目录开始。C:foo 相对于 C 盘的当前目录。
func IsAbs(p string) bool {
	vol := VolumeName(p)
	return len(vol) > 2 || strings.IndexAny(p[len(vol):], separators) == 0
}

// ToSlash 将反斜杠转换为正斜杠，不清理路径。
func ToSlash(p string) string {
	return strings.ReplaceAll(p, `\`, "/")
}

func separator(elem ...string) byte {
	for _, e := range elem {
		if i := strings.IndexAny(e, separators); i >= 0 {
			return e[i]
		}
	}
	return '/'
}

func format(p string, sep byte) string {
	if sep == '\\' {
		return strings.ReplaceAll(p, "/", `\`)
	}
	return ToSlash(p)
}

// Clean 清理重复分隔符、. 和 ..。盘符和 UNC 共享名不参与回退。
func Clean(p string) string {
	vol := VolumeName(p)
	if len(vol) > 2 && p == vol {
		return format(vol, separator(p))
	}
	return format(vol+path.Clean(ToSlash(p[len(vol):])), separator(p))
}

// Join 连接非空路径元素并清理结果。只有首个非空元素可以指定卷。
func Join(elem ...string) string {
	for len(elem) > 0 && elem[0] == "" {
		elem = elem[1:]
	}
	if len(elem) == 0 {
		return ""
	}

	vol := VolumeName(elem[0])
	parts := make([]string, 0, len(elem))
	parts = append(parts, ToSlash(elem[0][len(vol):]))
	for _, e := range elem[1:] {
		if e != "" {
			parts = append(parts, ToSlash(e))
		}
	}
	if len(parts) == 1 {
		return Clean(elem[0])
	}
	// UNC 共享名本身就是根，后续的 .. 不能移除共享名。
	if len(vol) > 2 && parts[0] == "" {
		parts[0] = "/"
	}
	return format(vol+path.Join(parts...), separator(elem...))
}

// Split 拆分目录和文件名，保留目录末尾的分隔符，不清理路径。
func Split(p string) (dir, file string) {
	start := len(VolumeName(p))
	i := start + strings.LastIndexAny(p[start:], separators) + 1
	return p[:i], p[i:]
}

// Dir 返回去掉最后一个元素后清理过的目录。
func Dir(p string) string {
	dir, _ := Split(p)
	return Clean(dir)
}

// Base 返回最后一个非空路径元素。空路径返回 "."，根目录返回分隔符。
func Base(p string) string {
	if p == "" {
		return "."
	}
	tail := p[len(VolumeName(p)):]
	if tail == "" {
		return string(separator(p))
	}
	return format(path.Base(ToSlash(tail)), separator(p))
}
