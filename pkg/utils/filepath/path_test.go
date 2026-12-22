package filepath

import "testing"

func TestDirPreservesForeignSeparator(t *testing.T) {
	tests := []struct {
		path string
		want string
	}{
		{`C:\wwwroot\.well-known\acme-challenge\token`, `C:\wwwroot\.well-known\acme-challenge`},
		{`C:\token`, `C:\`},
		{`\wwwroot\token`, `\wwwroot`},
		{`wwwroot\token`, `wwwroot`},
		{`\\server\share\dir\token`, `\\server\share\dir`},
		{"/var/www/token", "/var/www"},
		{"token", "."},
	}

	for _, tt := range tests {
		if got := Dir(tt.path); got != tt.want {
			t.Errorf("Dir(%q) = %q, want %q", tt.path, got, tt.want)
		}
	}
}

func TestJoinPreservesForeignSeparator(t *testing.T) {
	tests := []struct {
		elem []string
		want string
	}{
		{[]string{`C:\wwwroot`, ".well-known/acme-challenge/token"}, `C:\wwwroot\.well-known\acme-challenge\token`},
		{[]string{"/var/www", ".well-known/acme-challenge/token"}, "/var/www/.well-known/acme-challenge/token"},
		{[]string{`C:\wwwroot\`, "token"}, `C:\wwwroot\token`},
		{[]string{`C:\wwwroot`, `..\other`}, `C:\other`},
	}

	for _, tt := range tests {
		if got := Join(tt.elem...); got != tt.want {
			t.Errorf("Join(%q) = %q, want %q", tt.elem, got, tt.want)
		}
	}
}

func TestBasePreservesForeignSeparator(t *testing.T) {
	tests := []struct {
		path string
		want string
	}{
		{`C:\wwwroot\token`, "token"},
		{"/var/www/token", "token"},
		{"token", "token"},
		{"", "."},
	}

	for _, tt := range tests {
		if got := Base(tt.path); got != tt.want {
			t.Errorf("Base(%q) = %q, want %q", tt.path, got, tt.want)
		}
	}
}

// The FTP HTTP-01 challenger builds a remote path from a possibly Windows
// webroot while Certimate itself may run on Linux, then splits it back into
// directory and file name.
func TestJoinDirBaseWindowsWebRoot(t *testing.T) {
	challengePath := Join(`C:\wwwroot`, ".well-known/acme-challenge/token")

	if got, want := Dir(challengePath), `C:\wwwroot\.well-known\acme-challenge`; got != want {
		t.Errorf("Dir(Join(...)) = %q, want %q", got, want)
	}

	if got, want := Base(challengePath), "token"; got != want {
		t.Errorf("Base(Join(...)) = %q, want %q", got, want)
	}
}
