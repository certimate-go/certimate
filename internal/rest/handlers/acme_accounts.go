package handlers

import (
	"context"
	"strconv"

	"ganigeorgiev.com/pocketbase/pocketbase/core"
	"ganigeorgiev.com/pocketbase/pocketbase/tools/router"

	"github.com/certimate-go/certimate/internal/domain/dtos"
	"github.com/certimate-go/certimate/internal/rest/resp"
)

type acmeAccountService interface {
	List(ctx context.Context, req *dtos.ACMEAccountListReq) (*dtos.ACMEAccountListResp, error)
	Create(ctx context.Context, req *dtos.ACMEAccountCreateReq) (*dtos.ACMEAccountCreateResp, error)
	ExportKey(ctx context.Context, req *dtos.ACMEAccountExportKeyReq) (*dtos.ACMEAccountExportKeyResp, error)
	RotateKey(ctx context.Context, req *dtos.ACMEAccountRotateKeyReq) (*dtos.ACMEAccountRotateKeyResp, error)
	PrepareDNSPersist(ctx context.Context, req *dtos.DNSPersistPrepareReq) (*dtos.DNSPersistPrepareResp, error)
	CheckDNSPersist(ctx context.Context, req *dtos.DNSPersistCheckReq) (*dtos.DNSPersistCheckResp, error)
}

type ACMEAccountsHandler struct {
	service acmeAccountService
}

func NewACMEAccountsHandler(router *router.RouterGroup[*core.RequestEvent], service acmeAccountService) {
	handler := &ACMEAccountsHandler{service: service}

	group := router.Group("/acme-accounts")
	group.GET("", handler.listAccounts)
	group.POST("", handler.createAccount)
	group.GET("/{accountId}/key", handler.exportAccountKey)
	group.POST("/{accountId}/key/rotate", handler.rotateAccountKey)
	group.POST("/dns-persist/prepare", handler.prepareDNSPersist)
	group.POST("/dns-persist/check", handler.checkDNSPersist)
}

func (handler *ACMEAccountsHandler) prepareDNSPersist(e *core.RequestEvent) error {
	req := &dtos.DNSPersistPrepareReq{}
	if err := e.BindBody(req); err != nil {
		return resp.Err(e, err)
	}
	res, err := handler.service.PrepareDNSPersist(e.Request.Context(), req)
	if err != nil {
		return resp.Err(e, err)
	}
	return resp.Ok(e, res)
}

func (handler *ACMEAccountsHandler) checkDNSPersist(e *core.RequestEvent) error {
	req := &dtos.DNSPersistCheckReq{}
	if err := e.BindBody(req); err != nil {
		return resp.Err(e, err)
	}
	res, err := handler.service.CheckDNSPersist(e.Request.Context(), req)
	if err != nil {
		return resp.Err(e, err)
	}
	return resp.Ok(e, res)
}

func (handler *ACMEAccountsHandler) listAccounts(e *core.RequestEvent) error {
	page, _ := strconv.Atoi(e.Request.URL.Query().Get("page"))
	perPage, _ := strconv.Atoi(e.Request.URL.Query().Get("perPage"))
	ca := e.Request.URL.Query().Get("ca")

	req := &dtos.ACMEAccountListReq{}
	req.Page = page
	req.PerPage = perPage
	req.CA = ca

	res, err := handler.service.List(e.Request.Context(), req)
	if err != nil {
		return resp.Err(e, err)
	}

	return resp.Ok(e, res)
}

func (handler *ACMEAccountsHandler) createAccount(e *core.RequestEvent) error {
	req := &dtos.ACMEAccountCreateReq{}
	if err := e.BindBody(req); err != nil {
		return resp.Err(e, err)
	}

	res, err := handler.service.Create(e.Request.Context(), req)
	if err != nil {
		return resp.Err(e, err)
	}
	return resp.Ok(e, res)
}

func (handler *ACMEAccountsHandler) exportAccountKey(e *core.RequestEvent) error {
	req := &dtos.ACMEAccountExportKeyReq{}
	req.AccountId = e.Request.PathValue("accountId")

	res, err := handler.service.ExportKey(e.Request.Context(), req)
	if err != nil {
		return resp.Err(e, err)
	}

	return resp.Ok(e, res)
}

func (handler *ACMEAccountsHandler) rotateAccountKey(e *core.RequestEvent) error {
	req := &dtos.ACMEAccountRotateKeyReq{}
	req.AccountId = e.Request.PathValue("accountId")

	res, err := handler.service.RotateKey(e.Request.Context(), req)
	if err != nil {
		return resp.Err(e, err)
	}

	return resp.Ok(e, res)
}
