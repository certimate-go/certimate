package filepath

import (
	"path"
	stdfilepath "path/filepath"
	"strings"
)

const (
	separatorOnWindows = "\\"
	separatorOnUnix    = "/"
)

// 与标准库中的 [filepath.Dir] 类似，但会尝试保留原有的路径分隔符。
// 路径可以是远端（FTP/SSH）路径，其分隔符可能与本机操作系统不同，
// 因此纯 Windows 风格路径在 Unix 上、纯 Unix 风格路径在 Windows 上
// 也能正确拆分。
//
// 入参:
//   - path: 文件路径。
//
// 出参:
//   - 目录路径。
func Dir(p string) string {
	sep := detectSeparator(p)

	// The root of a UNC share is its own directory: \\server\share\
	if sep == separatorOnWindows {
		if share, ok := uncShareRoot(p); ok {
			return share + separatorOnWindows
		}
	}

	slash, unc := toSlash(p, sep)
	dir := fromSlash(path.Dir(slash), sep, unc)

	// path.Dir("C:/token") is "C:", but the directory of a file in the
	// root of a drive is the root itself: C:\
	if sep == separatorOnWindows && isDrive(dir) && len(p) > 2 && p[2] == '\\' {
		dir += separatorOnWindows
	}

	return dir
}

// 与标准库中的 [filepath.Join] 类似，但会尝试保留原有的路径分隔符。
// 第一个能判定分隔符的元素决定结果的分隔符，其余元素中的分隔符
// 会被统一转换，"."、".." 等元素按 [filepath.Join] 的规则清理。
//
// 入参:
//   - elem: 路径元素。
//
// 出参:
//   - 连接后的路径。
func Join(elem ...string) string {
	sep := string(stdfilepath.Separator)

	for _, e := range elem {
		if s, ok := decisiveSeparator(e); ok {
			sep = s
			break
		}
	}

	slashElem := make([]string, len(elem))
	unc := false

	for i, e := range elem {
		var elemUNC bool

		slashElem[i], elemUNC = toSlash(e, sep)
		if i == 0 {
			unc = elemUNC
		}
	}

	joined := path.Join(slashElem...)

	if sep == separatorOnUnix {
		// Preserve the previous behaviour of normalizing Windows
		// separators inside elements of a Unix-style path.
		joined = strings.ReplaceAll(joined, separatorOnWindows, separatorOnUnix)
	}

	return fromSlash(joined, sep, unc)
}

// 与标准库中的 [filepath.Base] 类似，但会尝试保留原有的路径分隔符。
//
// 入参:
//   - path: 文件路径。
//
// 出参:
//   - 路径的最后一个元素。
func Base(p string) string {
	sep := detectSeparator(p)
	slash, _ := toSlash(p, sep)

	return fromSlash(path.Base(slash), sep, false)
}

// decisiveSeparator reports the separator of a path that uses only one
// kind of separator. Mixed paths and paths without any separator are
// not decisive.
func decisiveSeparator(p string) (string, bool) {
	hasWindows := strings.Contains(p, separatorOnWindows)
	hasUnix := strings.Contains(p, separatorOnUnix)

	switch {
	case hasWindows && !hasUnix:
		return separatorOnWindows, true
	case hasUnix && !hasWindows:
		return separatorOnUnix, true
	default:
		return "", false
	}
}

func detectSeparator(p string) string {
	if sep, ok := decisiveSeparator(p); ok {
		return sep
	}

	return string(stdfilepath.Separator)
}

// toSlash converts a path to slash-separated form for processing with
// the path package. A leading UNC prefix (\\server\share) is stripped
// and reported separately because path.Clean would collapse it.
func toSlash(p, sep string) (string, bool) {
	unc := sep == separatorOnWindows && strings.HasPrefix(p, `\\`)
	if unc {
		p = strings.TrimPrefix(p, `\\`)
	}

	if sep == separatorOnWindows {
		p = strings.ReplaceAll(p, separatorOnWindows, separatorOnUnix)
	}

	return p, unc
}

func fromSlash(p, sep string, unc bool) string {
	if sep == separatorOnWindows {
		p = strings.ReplaceAll(p, separatorOnUnix, separatorOnWindows)
	}

	if unc {
		p = `\\` + strings.TrimPrefix(p, separatorOnWindows)
	}

	return p
}

// uncShareRoot returns the \\server\share prefix if p is exactly a UNC
// share root (with an optional trailing separator).
func uncShareRoot(p string) (string, bool) {
	rest, ok := strings.CutPrefix(p, `\\`)
	if !ok {
		return "", false
	}

	parts := strings.Split(strings.TrimSuffix(rest, separatorOnWindows), separatorOnWindows)
	if len(parts) != 2 || parts[0] == "" || parts[1] == "" {
		return "", false
	}

	return `\\` + parts[0] + separatorOnWindows + parts[1], true
}

func isDrive(p string) bool {
	return len(p) == 2 && p[1] == ':' &&
		(('a' <= p[0] && p[0] <= 'z') || ('A' <= p[0] && p[0] <= 'Z'))
}
