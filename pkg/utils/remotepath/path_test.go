package remotepath

import "testing"

func TestJoin(t *testing.T) {
	for _, tt := range []struct {
		elem []string
		want string
	}{
		{nil, ""},
		{[]string{"", ""}, ""},
		{[]string{"www", "", "token"}, "www/token"},
		{[]string{"/", "/.well-known/acme-challenge/token"}, "/.well-known/acme-challenge/token"},
		{[]string{"/var/www/", `..\other`}, "/var/other"},
		{[]string{"/srv/www", `sub\dir`, "..", "token"}, "/srv/www/sub/token"},
		{[]string{`www\root`, "/.well-known/token"}, `www\root\.well-known\token`},
		{[]string{`C:\wwwroot\`, "/.well-known/acme-challenge/token"}, `C:\wwwroot\.well-known\acme-challenge\token`},
		{[]string{`C:\wwwroot`, `..\other`}, `C:\other`},
		{[]string{`C:\wwwroot`, ".."}, `C:\`},
		{[]string{`C:\`, `..\other`}, `C:\other`},
		{[]string{"C:", "file"}, "C:file"},
		{[]string{"C:/wwwroot/", `dir\token`}, "C:/wwwroot/dir/token"},
		{[]string{`C:\wwwroot\docs/../`, "/.well-known/token"}, `C:\wwwroot\.well-known\token`},
		{[]string{"", `\\server\share`, `..\other`}, `\\server\share\other`},
		{[]string{`\\server\share\site\`, "/.well-known/token"}, `\\server\share\site\.well-known\token`},
		{[]string{"//server/share", "../../token"}, "//server/share/token"},
	} {
		if got := Join(tt.elem...); got != tt.want {
			t.Errorf("Join(%q) = %q, want %q", tt.elem, got, tt.want)
		}
	}
}

func TestPath(t *testing.T) {
	for _, tt := range []struct {
		input, clean, dir, base, volume string
		abs                             bool
	}{
		{"", ".", ".", ".", "", false},
		{"token", "token", ".", "token", "", false},
		{"/", "/", "/", "/", "", true},
		{"/var//www/./token", "/var/www/token", "/var/www", "token", "", true},
		{`www\dir\`, `www\dir`, `www\dir`, "dir", "", false},
		{`\wwwroot\token`, `\wwwroot\token`, `\wwwroot`, "token", "", true},
		{`C:\`, `C:\`, `C:\`, `\`, "C:", true},
		{`C:\token`, `C:\token`, `C:\`, "token", "C:", true},
		{`C:\wwwroot\.well-known\acme-challenge\token`, `C:\wwwroot\.well-known\acme-challenge\token`, `C:\wwwroot\.well-known\acme-challenge`, "token", "C:", true},
		{`C:\dir\..\..\token`, `C:\token`, `C:\`, "token", "C:", true},
		{`D:/dir\..\token`, "D:/token", "D:/", "token", "D:", true},
		{"c:token", "c:token", "c:.", "token", "c:", false},
		{`\\srv\share`, `\\srv\share`, `\\srv\share`, `\`, `\\srv\share`, true},
		{`\\srv\share\`, `\\srv\share\`, `\\srv\share\`, `\`, `\\srv\share`, true},
		{`\\srv\share\..\token`, `\\srv\share\token`, `\\srv\share\`, "token", `\\srv\share`, true},
		{`//srv/share/site/文件`, "//srv/share/site/文件", "//srv/share/site", "文件", "//srv/share", true},
	} {
		for _, op := range []struct {
			name string
			fn   func(string) string
			want string
		}{
			{"Clean", Clean, tt.clean},
			{"Dir", Dir, tt.dir},
			{"Base", Base, tt.base},
			{"VolumeName", VolumeName, tt.volume},
		} {
			if got := op.fn(tt.input); got != op.want {
				t.Errorf("%s(%q) = %q, want %q", op.name, tt.input, got, op.want)
			}
		}
		if got := IsAbs(tt.input); got != tt.abs {
			t.Errorf("IsAbs(%q) = %t, want %t", tt.input, got, tt.abs)
		}
	}
}

func TestSplit(t *testing.T) {
	for _, tt := range []struct{ input, dir, file string }{
		{"token", "", "token"},
		{"C:token", "C:", "token"},
		{`C:\www/dir\token`, `C:\www/dir\`, "token"},
		{`\\srv\share`, `\\srv\share`, ""},
		{"/var/www/", "/var/www/", ""},
	} {
		if dir, file := Split(tt.input); dir != tt.dir || file != tt.file {
			t.Errorf("Split(%q) = (%q, %q), want (%q, %q)", tt.input, dir, file, tt.dir, tt.file)
		}
	}
	if got := ToSlash(`\\srv\share\..\dir\`); got != "//srv/share/../dir/" {
		t.Errorf("ToSlash changed more than separators: %q", got)
	}
}
