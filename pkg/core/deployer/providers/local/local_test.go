package local

import (
	"crypto/ecdsa"
	"crypto/elliptic"
	"crypto/rand"
	"crypto/x509"
	"encoding/pem"
	"io"
	"math/big"
	"os"
	"path/filepath"
	"runtime"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestDeployPrivateFiles(t *testing.T) {
	if runtime.GOOS == "windows" {
		t.Skip("requires Unix file permissions")
	}

	key, err := ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
	require.NoError(t, err)
	template := &x509.Certificate{SerialNumber: big.NewInt(1)}
	certDER, err := x509.CreateCertificate(rand.Reader, template, template, &key.PublicKey, key)
	require.NoError(t, err)
	keyDER, err := x509.MarshalPKCS8PrivateKey(key)
	require.NoError(t, err)
	certPEM := string(pem.EncodeToMemory(&pem.Block{Type: "CERTIFICATE", Bytes: certDER}))
	keyPEM := string(pem.EncodeToMemory(&pem.Block{Type: "PRIVATE KEY", Bytes: keyDER}))

	for _, format := range []string{FILE_FORMAT_PEM, FILE_FORMAT_PFX, FILE_FORMAT_JKS} {
		t.Run(format, func(t *testing.T) {
			base := t.TempDir()
			require.NoError(t, os.Chmod(base, 0o755))
			dir := filepath.Join(base, "private")
			path := filepath.Join(dir, "key")
			cfg := &DeployerConfig{
				FileFormat:     format,
				FilePathForCrt: path,
				PfxPassword:    "password",
				JksAlias:       "alias",
				JksKeypass:     "password",
				JksStorepass:   "password",
			}
			if format == FILE_FORMAT_PEM {
				cfg.FilePathForKey = path
				cfg.FilePathForCrt = filepath.Join(base, "public.pem")
				cfg.FilePathForCrtOnlyServer = filepath.Join(dir, "server.pem")
				require.NoError(t, os.WriteFile(cfg.FilePathForCrt, nil, 0o600))
				require.NoError(t, os.Chmod(cfg.FilePathForCrt, 0o644))
			}

			deployer, err := NewDeployer(cfg)
			require.NoError(t, err)
			deployer.SetLogger(nil)
			deploy := func(wantMode os.FileMode) []byte {
				t.Helper()
				_, err := deployer.Deploy(t.Context(), certPEM, keyPEM)
				require.NoError(t, err)
				checkMode(t, path, wantMode)
				checkMode(t, dir, 0o700)
				checkMode(t, base, 0o755)
				data, err := os.ReadFile(path)
				require.NoError(t, err)
				require.NotEmpty(t, data)
				if format == FILE_FORMAT_PEM {
					checkMode(t, cfg.FilePathForCrt, 0o644)
					assert.Equal(t, keyPEM, string(data))
				}
				return data
			}
			deploy(0o600)

			require.NoError(t, os.WriteFile(path, []byte("old"), 0o600))
			require.NoError(t, os.Chmod(path, 0o640))
			reader, err := os.Open(path)
			require.NoError(t, err)
			defer reader.Close()
			data := deploy(0o640)
			require.NotEqual(t, []byte("old"), data)
			updated, err := io.ReadAll(reader)
			require.NoError(t, err)
			assert.Equal(t, data, updated)

			target := filepath.Join(dir, "target")
			require.NoError(t, os.Remove(path))
			require.NoError(t, os.Mkdir(target, 0o700))
			require.NoError(t, os.Symlink(target, path))
			_, err = deployer.Deploy(t.Context(), certPEM, keyPEM)
			require.Error(t, err)
			require.NoError(t, os.Remove(target))
			data = deploy(0o600)
			written, err := os.ReadFile(target)
			require.NoError(t, err)
			assert.Equal(t, data, written)
		})
	}
}

func checkMode(t *testing.T, path string, want os.FileMode) {
	t.Helper()
	info, err := os.Stat(path)
	require.NoError(t, err)
	if got := info.Mode().Perm(); got != want {
		t.Errorf("%s: got %#o, want %#o", filepath.Base(path), got, want)
	}
}
