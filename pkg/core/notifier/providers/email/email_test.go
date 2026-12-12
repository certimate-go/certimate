package email_test

import (
	"errors"
	"io"
	"mime"
	"mime/multipart"
	"mime/quotedprintable"
	"net"
	"net/mail"
	"net/textproto"
	"strings"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/certimate-go/certimate/pkg/core/notifier/providers/email"
)

type mailPart struct {
	mediaType string
	body      string
}

func TestNotify_MessageFormat(t *testing.T) {
	testCases := []struct {
		name    string
		format  string
		message string
		want    []mailPart
	}{
		{
			name:    "plain",
			format:  email.MESSAGE_FORMAT_PLAIN,
			message: "Cannot issue for \"example.invalid\"\na < b & c",
			want: []mailPart{
				{"text/plain", "Cannot issue for \"example.invalid\"\na < b & c"},
			},
		},
		{
			name:    "html with special characters",
			format:  email.MESSAGE_FORMAT_HTML,
			message: `<b>Error</b>: Cannot issue for "example.invalid", it's R&amp;D &lt;test&gt;`,
			want: []mailPart{
				{"text/plain", `Error: Cannot issue for "example.invalid", it's R&D <test>`},
				{"text/html", `<b>Error</b>: Cannot issue for &#34;example.invalid&#34;, it&#39;s R&amp;D &lt;test&gt;`},
			},
		},
		{
			name:    "html with line breaks",
			format:  email.MESSAGE_FORMAT_HTML,
			message: "<div>\n<h1>Failed</h1>\n<p>one<br>two<br />\nthree</p><ul><li>four</li><li>five</li></ul>\n</div>",
			want: []mailPart{
				{"text/plain", "Failed\none\ntwo\nthree\nfour\nfive"},
				{"text/html", "<div>\n<h1>Failed</h1>\n<p>one<br>two<br/>\nthree</p><ul><li>four</li><li>five</li></ul>\n</div>"},
			},
		},
		{
			name:    "html with unsafe content",
			format:  email.MESSAGE_FORMAT_HTML,
			message: `ok<script>alert("x")</script>`,
			want: []mailPart{
				{"text/plain", "ok"},
				{"text/html", "ok"},
			},
		},
	}

	for _, tc := range testCases {
		t.Run(tc.name, func(t *testing.T) {
			port, received := startSmtpServer(t)

			notifier, err := email.NewNotifier(&email.NotifierConfig{
				SmtpHost:        "127.0.0.1",
				SmtpPort:        port,
				SenderAddress:   "sender@example.com",
				ReceiverAddress: "receiver@example.com",
				MessageFormat:   tc.format,
			})
			require.NoError(t, err)

			_, err = notifier.Notify(t.Context(), "subject", tc.message)
			require.NoError(t, err)

			assert.Equal(t, tc.want, parseMailParts(t, <-received))
		})
	}
}

// startSmtpServer accepts a single connection and returns the mail data it receives.
func startSmtpServer(t *testing.T) (int32, <-chan string) {
	t.Helper()

	listener, err := net.Listen("tcp", "127.0.0.1:0")
	require.NoError(t, err)
	t.Cleanup(func() { listener.Close() })

	received := make(chan string, 1)
	go func() {
		conn, err := listener.Accept()
		if err != nil {
			return
		}

		c := textproto.NewConn(conn)
		defer c.Close()

		c.PrintfLine("220 localhost")
		for {
			line, err := c.ReadLine()
			if err != nil {
				return
			}

			switch command, _, _ := strings.Cut(line, " "); strings.ToUpper(command) {
			case "DATA":
				c.PrintfLine("354 go ahead")
				data, err := c.ReadDotBytes()
				if err != nil {
					return
				}
				received <- string(data)
				c.PrintfLine("250 ok")
			case "QUIT":
				c.PrintfLine("221 bye")
				return
			default:
				c.PrintfLine("250 ok")
			}
		}
	}()

	return int32(listener.Addr().(*net.TCPAddr).Port), received
}

func parseMailParts(t *testing.T, data string) []mailPart {
	t.Helper()

	msg, err := mail.ReadMessage(strings.NewReader(data))
	require.NoError(t, err)

	mediaType, params, err := mime.ParseMediaType(msg.Header.Get("Content-Type"))
	require.NoError(t, err)

	if mediaType != "multipart/alternative" {
		require.Equal(t, "quoted-printable", msg.Header.Get("Content-Transfer-Encoding"))
		return []mailPart{{mediaType, readBody(t, quotedprintable.NewReader(msg.Body))}}
	}

	parts := make([]mailPart, 0)
	reader := multipart.NewReader(msg.Body, params["boundary"])
	for {
		part, err := reader.NextPart() // decodes quoted-printable
		if errors.Is(err, io.EOF) {
			return parts
		}
		require.NoError(t, err)

		mediaType, _, err := mime.ParseMediaType(part.Header.Get("Content-Type"))
		require.NoError(t, err)

		parts = append(parts, mailPart{mediaType, readBody(t, part)})
	}
}

func readBody(t *testing.T, r io.Reader) string {
	t.Helper()

	body, err := io.ReadAll(r)
	require.NoError(t, err)

	return strings.TrimSuffix(strings.ReplaceAll(string(body), "\r\n", "\n"), "\n")
}
