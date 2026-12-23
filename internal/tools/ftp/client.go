package ftp

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"io"
	"net"
	"strconv"
	"strings"
	"sync"

	"github.com/jlaffaye/ftp"

	"github.com/certimate-go/certimate/pkg/utils/remotepath"
)

type Client struct {
	cli *ftp.ServerConn

	wdMu sync.Mutex
}

func NewClient(config *Config) (*Client, error) {
	if config == nil {
		return nil, fmt.Errorf("the configuration of FTP client is nil")
	}

	client, err := createFtpClient(config)
	if err != nil {
		return nil, fmt.Errorf("ftp: %w", err)
	}

	return &Client{cli: client}, nil
}

func (c *Client) RawClient() *ftp.ServerConn {
	return c.cli
}

func (c *Client) ChangeDir(ctx context.Context, path string) error {
	_, err := wrapFuncCtx(ctx, func() (struct{}, error) {
		c.wdMu.Lock()
		defer c.wdMu.Unlock()

		err := c.cli.ChangeDir(remotepath.Clean(path))
		return struct{}{}, err
	})
	if err != nil {
		return fmt.Errorf("ftp: failed to change directory: %w", err)
	}

	return nil
}

func (c *Client) CurrentDir(ctx context.Context) (string, error) {
	currentDir, err := wrapFuncCtx(ctx, func() (string, error) {
		c.wdMu.Lock()
		defer c.wdMu.Unlock()

		return c.cli.CurrentDir()
	})
	if err != nil {
		return "", fmt.Errorf("ftp: failed to get current directory: %w", err)
	}

	return currentDir, nil
}

func (c *Client) Delete(ctx context.Context, path string) error {
	_, err := wrapFuncCtx(ctx, func() (struct{}, error) {
		return struct{}{}, c.withFile(path, false, c.cli.Delete)
	})
	if err != nil {
		return fmt.Errorf("ftp: failed to delete file: %w", err)
	}

	return nil
}

func (c *Client) Mkdir(ctx context.Context, path string) error {
	_, err := wrapFuncCtx(ctx, func() (struct{}, error) {
		c.wdMu.Lock()
		defer c.wdMu.Unlock()

		err := c.cli.MakeDir(remotepath.Clean(path))
		return struct{}{}, err
	})
	if err != nil {
		return fmt.Errorf("ftp: failed to create directory: %w", err)
	}

	return nil
}

func (c *Client) MkdirAll(ctx context.Context, path string) error {
	if path == "" || path == "." {
		return nil
	}

	_, err := wrapFuncCtx(ctx, func() (struct{}, error) {
		return struct{}{}, c.withDir(remotepath.Clean(path), true, func() error { return nil })
	})
	if err != nil {
		return fmt.Errorf("ftp: failed to create directory: %w", err)
	}

	return nil
}

func (c *Client) withFile(path string, createDir bool, fn func(string) error) error {
	dir, name := remotepath.Split(path)
	if name == "" || name == "." || name == ".." {
		return fmt.Errorf("ftp: missing file name in %q", path)
	}
	return c.withDir(remotepath.Clean(dir), createDir, func() error { return fn(name) })
}

// withDir 在同一个工作目录中完成操作，并恢复原目录，避免相对路径受前一次上传影响。
func (c *Client) withDir(dir string, create bool, fn func() error) (err error) {
	c.wdMu.Lock()
	defer c.wdMu.Unlock()

	if dir == "." {
		return fn()
	}
	wd, err := c.cli.CurrentDir()
	if err != nil {
		return err
	}
	if wd == dir {
		return fn()
	}
	defer func() {
		if restoreErr := c.cli.ChangeDir(wd); restoreErr != nil {
			err = errors.Join(err, fmt.Errorf("ftp: failed to restore working directory: %w", restoreErr))
		}
	}()

	if err := c.enterDir(dir, create); err != nil {
		return err
	}
	return fn()
}

// 先让服务器解析完整目录。若目录尚不存在，从最近可访问的父目录逐级进入。
// 盘符根、UNC 共享根和 .. 只能切换，不能创建。
func (c *Client) enterDir(dir string, create bool) error {
	var pending []string
	for dir != "." {
		err := c.cli.ChangeDir(dir)
		if err == nil {
			break
		}

		parent, name := remotepath.Dir(dir), remotepath.Base(dir)
		if parent == dir || name == ".." {
			return fmt.Errorf("ftp: cannot enter %q: %w", dir, err)
		}
		pending = append(pending, name)
		dir = parent
	}

	for i := len(pending) - 1; i >= 0; i-- {
		name := pending[i]
		if err := c.cli.ChangeDir(name); err != nil {
			if !create {
				return err
			}
			// 其他任务可能已在 CWD 和 MKD 之间创建该目录。
			mkdirErr := c.cli.MakeDir(name)
			if err := c.cli.ChangeDir(name); err != nil {
				return fmt.Errorf("ftp: cannot enter %q: %w", name, errors.Join(mkdirErr, err))
			}
		}
	}
	return nil
}

func (c *Client) Retrieve(ctx context.Context, path string) (*File, error) {
	file, err := wrapFuncCtx(ctx, func() (*File, error) {
		c.wdMu.Lock()
		defer c.wdMu.Unlock()

		// RETR 的传输要在调用方关闭文件后才结束，传输期间不能用 CWD 恢复目录。
		return c.cli.Retr(remotepath.Clean(path))
	})
	if err != nil {
		return nil, fmt.Errorf("ftp: failed to retrieve file: %w", err)
	}

	return file, nil
}

// Store 自动创建目标目录，并在该目录下仅以文件名上传。
func (c *Client) Store(ctx context.Context, path string, reader io.Reader, offset uint64) error {
	_, err := wrapFuncCtx(ctx, func() (struct{}, error) {
		return struct{}{}, c.withFile(path, true, func(name string) error {
			return c.cli.StorFrom(name, reader, offset)
		})
	})
	if err != nil {
		return fmt.Errorf("ftp: failed to store file: %w", err)
	}

	return nil
}

func (c *Client) StoreString(ctx context.Context, path string, data string) error {
	reader := strings.NewReader(data)
	return c.Store(ctx, path, reader, 0)
}

func (c *Client) StoreBytes(ctx context.Context, path string, data []byte) error {
	reader := bytes.NewReader(data)
	return c.Store(ctx, path, reader, 0)
}

func (c *Client) Quit() error {
	c.cli.Logout()
	err := c.cli.Quit()
	if err != nil {
		return fmt.Errorf("ftp: failed to quit: %w", err)
	}

	return nil
}

func createFtpClient(config *Config) (*ftp.ServerConn, error) {
	client, err := ftp.Dial(resolveAddr(config.Host, config.Port))
	if err != nil {
		return nil, err
	}

	if config.Username != "" || config.Password != "" {
		if err = client.Login(config.Username, config.Password); err != nil {
			return nil, err
		}
	}

	return client, nil
}

func resolveAddr(host string, port int) string {
	if port == 0 {
		port = defaultPort
	}
	return net.JoinHostPort(host, strconv.Itoa(port))
}

func wrapFuncCtx[T any](ctx context.Context, fn func() (T, error)) (T, error) {
	type result struct {
		res T
		err error
	}

	done := make(chan result, 1)

	go func() {
		res, err := fn()
		done <- result{res, err}
	}()

	select {
	case <-ctx.Done():
		var res T
		return res, ctx.Err()
	case r := <-done:
		return r.res, r.err
	}
}
