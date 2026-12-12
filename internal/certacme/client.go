package certacme

import (
	"bytes"
	"context"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"sync/atomic"

	"github.com/go-acme/lego/v5/lego"

	"github.com/certimate-go/certimate/internal/app"
)

type ACMEClient struct {
	client          *lego.Client
	account         *ACMEAccount
	finalizeTracker *acmeFinalizeTracker
}

// Deprecated: use [NewACMEClientWithAccount] instead.
func NewACMEClient(config *ACMEConfig, email string, configures ...func(*lego.Config) error) (*ACMEClient, error) {
	account, err := CreateACMEAccountWithSingleFlight(context.Background(), config, email)
	if err != nil {
		return nil, err
	}

	mergedConfigures := []func(*lego.Config) error{
		func(legoCfg *lego.Config) error {
			legoCfg.CADirURL = config.CADirUrl
			return nil
		},
	}
	mergedConfigures = append(mergedConfigures, configures...)
	return newACMEClientWithAccount(account, mergedConfigures...)
}

func NewACMEClientWithAccount(account *ACMEAccount, configures ...func(*lego.Config) error) (*ACMEClient, error) {
	return newACMEClientWithAccount(account, configures...)
}

func newACMEClientWithAccount(account *ACMEAccount, configures ...func(*lego.Config) error) (*ACMEClient, error) {
	if account == nil {
		return nil, fmt.Errorf("the acme account is nil")
	}

	legoCfg := lego.NewConfig(account)
	legoCfg.UserAgent = app.AppUserAgent
	legoCfg.CADirURL = account.ACMEDirectoryUrl

	errs := make([]error, 0)
	for _, configure := range configures {
		if err := configure(legoCfg); err != nil {
			errs = append(errs, err)
		}
	}

	if len(errs) > 0 {
		return nil, errors.Join(errs...)
	}

	finalizeTracker := &acmeFinalizeTracker{}
	if legoCfg.HTTPClient != nil {
		// 复制一份 HTTP 客户端，避免修改调用方传入的实例
		httpClient := *legoCfg.HTTPClient
		finalizeTracker.base = httpClient.Transport
		if finalizeTracker.base == nil {
			finalizeTracker.base = http.DefaultTransport
		}
		httpClient.Transport = finalizeTracker
		legoCfg.HTTPClient = &httpClient
	}

	legoClient, err := lego.NewClient(legoCfg)
	if err != nil {
		return nil, err
	}

	return &ACMEClient{
		client:          legoClient,
		account:         account,
		finalizeTracker: finalizeTracker,
	}, nil
}

// acmeFinalizeTracker 记录 CA 是否已接受过 finalize 请求（即携带 CSR 的 POST 请求返回了非错误状态码）。
// lego 不暴露订单所处的阶段，借助它可以判断整体重试是否会导致重复签发。
type acmeFinalizeTracker struct {
	base             http.RoundTripper
	finalizeAccepted atomic.Bool
}

var _ http.RoundTripper = (*acmeFinalizeTracker)(nil)

func (t *acmeFinalizeTracker) RoundTrip(req *http.Request) (*http.Response, error) {
	if req.Method != http.MethodPost || req.Body == nil || req.Body == http.NoBody {
		return t.base.RoundTrip(req)
	}

	body, err := io.ReadAll(req.Body)
	_ = req.Body.Close()
	if err != nil {
		return nil, err
	}

	clone := req.Clone(req.Context())
	clone.Body = io.NopCloser(bytes.NewReader(body))
	clone.GetBody = func() (io.ReadCloser, error) {
		return io.NopCloser(bytes.NewReader(body)), nil
	}
	clone.ContentLength = int64(len(body))

	resp, err := t.base.RoundTrip(clone)
	if err == nil && resp.StatusCode < http.StatusBadRequest && isACMEFinalizeRequestBody(body) {
		t.finalizeAccepted.Store(true)
	}

	return resp, err
}

// Active 返回是否已接管 HTTP 传输层（未接管时无法判断 finalize 状态）。
func (t *acmeFinalizeTracker) Active() bool {
	return t != nil && t.base != nil
}

func (t *acmeFinalizeTracker) FinalizeAccepted() bool {
	return t != nil && t.finalizeAccepted.Load()
}

func (t *acmeFinalizeTracker) Reset() {
	if t != nil {
		t.finalizeAccepted.Store(false)
	}
}

// isACMEFinalizeRequestBody 判断 JWS 请求体的载荷中是否包含 CSR（RFC 8555 §7.4 finalize 请求）。
func isACMEFinalizeRequestBody(body []byte) bool {
	jws := struct {
		Payload string `json:"payload"`
	}{}
	if err := json.Unmarshal(body, &jws); err != nil || jws.Payload == "" {
		return false
	}

	payload, err := base64.RawURLEncoding.DecodeString(jws.Payload)
	if err != nil {
		return false
	}

	fields := map[string]json.RawMessage{}
	if err := json.Unmarshal(payload, &fields); err != nil {
		return false
	}

	_, ok := fields["csr"]
	return ok
}
