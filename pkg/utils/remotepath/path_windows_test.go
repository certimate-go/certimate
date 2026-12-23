package remotepath

import (
	"errors"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

// 以 Windows 版 filepath 为参照，比较使用反斜杠的盘符、UNC 和相对路径。
func TestWindowsFilepath(t *testing.T) {
	for _, p := range []string{
		`C:\`,
		`D:\目录 123\域名\`,
		`E:\site\.well-known\acme-challenge\token`,
		`C:\目录\..\..\target`,
		`Z:\a\\b\..\c`,
		`\\server\share`,
		`\\server\share\`,
		`\\server\share\site\token`,
		`\\server\share\..\other`,
		`C:folder\file`,
		`.\纯中文\证书.crt`,
		`..\..\folder\file`,
		`site\..\site\token`,
	} {
		for _, op := range []struct{ name, got, want string }{
			{"Clean", Clean(p), filepath.Clean(p)},
			{"Dir", Dir(p), filepath.Dir(p)},
			{"Base", Base(p), filepath.Base(p)},
			{"VolumeName", VolumeName(p), filepath.VolumeName(p)},
			{"ToSlash", ToSlash(p), filepath.ToSlash(p)},
		} {
			if op.got != op.want {
				t.Errorf("%s(%q) = %q, want %q", op.name, p, op.got, op.want)
			}
		}
		if got, want := IsAbs(p), filepath.IsAbs(p); got != want {
			t.Errorf("IsAbs(%q) = %t, want %t", p, got, want)
		}
		wantDir, wantFile := filepath.Split(p)
		if dir, file := Split(p); dir != wantDir || file != wantFile {
			t.Errorf("Split(%q) = (%q, %q), want (%q, %q)", p, dir, file, wantDir, wantFile)
		}
		for _, suffix := range []string{"token", ".well-known/acme-challenge/token", `..\other`, `..\..\..\target`} {
			if got, want := Join(p, suffix), filepath.Join(p, suffix); got != want {
				t.Errorf("Join(%q, %q) = %q, want %q", p, suffix, got, want)
			}
		}
	}
}

func TestWindowsFileIO(t *testing.T) {
	base := t.TempDir()
	slash := ToSlash(Join(base, `站点 文件\路径\..\wwwroot\`, "/.well-known/acme-challenge/token"))
	native := filepath.Join(base, "站点 文件", "wwwroot", ".well-known", "acme-challenge", "token")
	if strings.Contains(slash, `\`) {
		t.Fatalf("unexpected backslash in %q", slash)
	}

	if err := os.MkdirAll(Dir(slash), 0o700); err != nil {
		t.Fatal(err)
	}
	const content = "test-data"
	if err := os.WriteFile(slash, []byte(content), 0o600); err != nil {
		t.Fatal(err)
	}
	data, err := os.ReadFile(native)
	if err != nil {
		t.Fatal(err)
	}
	if string(data) != content {
		t.Fatalf("read %q, want %q", data, content)
	}
	if err := os.Remove(native); err != nil {
		t.Fatal(err)
	}
	if _, err := os.Stat(slash); !errors.Is(err, os.ErrNotExist) {
		t.Errorf("stat %q after removal: got %v, want file not found", slash, err)
	}
}
