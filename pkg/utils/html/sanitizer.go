package html

import (
	"html"
	"regexp"
	"strings"

	"github.com/microcosm-cc/bluemonday"
)

var htmlLineEndRegexp = regexp.MustCompile(`(?i)(?:<br\b[^>]*>|</(?:p|div|h[1-6]|li|tr)\s*>)[ \t]*\r?\n?`)

// 清理 HTML 字符串，仅保留安全部分。
//
// 入参:
//   - s: HTML 字符串。
//
// 出参:
//   - 清理后的 HTML 字符串。
func Sanitize(s string) string {
	return bluemonday.UGCPolicy().Sanitize(s)
}

// 与 [Sanitize] 类似，但使用严格策略。
//
// 入参:
//   - s: HTML 字符串。
//
// 出参:
//   - 清理后的 HTML 字符串。
func SanitizeStrict(s string) string {
	return bluemonday.StrictPolicy().Sanitize(s)
}

// 将 HTML 字符串转换为纯文本，会尽可能地保留原换行行为和转义字符。
//
// 入参:
//   - s: HTML 字符串。
//
// 出参:
//   - 转换后的纯文本字符串。
func ToPlainText(s string) string {
	s = htmlLineEndRegexp.ReplaceAllString(s, "\n")
	s = html.UnescapeString(SanitizeStrict(s))
	return strings.TrimSpace(s)
}
