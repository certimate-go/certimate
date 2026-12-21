package html_test

import (
	"testing"

	"github.com/stretchr/testify/assert"

	xhtml "github.com/certimate-go/certimate/pkg/utils/html"
)

func TestUtil(t *testing.T) {
	t.Run("ToPlainText", func(t *testing.T) {
		testCases := []struct {
			html  string
			plain string
		}{
			{"ok", "ok"},
			{"<b>Error</b>: Cannot issue for &#34;example.invalid&#34;, it&#39;s R&amp;D &lt;test&gt;", "Error: Cannot issue for \"example.invalid\", it's R&D <test>"},
			{"<div>\n<h1>Failed</h1>\n<p>one<br>two<br/>\nthree</p><ul><li>four</li><li>five</li></ul>\n</div>", "Failed\none\ntwo\nthree\nfour\nfive"},
		}

		for _, tc := range testCases {
			assert.Equal(t, tc.plain, xhtml.ToPlainText(tc.html))
		}
	})
}
