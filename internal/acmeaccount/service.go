package acmeaccount

import (
	"context"
	"fmt"

	"github.com/certimate-go/certimate/internal/certacme"
	"github.com/certimate-go/certimate/internal/domain"
	"github.com/certimate-go/certimate/internal/domain/dtos"
)

type acmeAccountRepository interface {
	List(ctx context.Context, page, perPage int, ca string) ([]*domain.ACMEAccount, int64, error)
	GetById(ctx context.Context, id string) (*domain.ACMEAccount, error)
}

type Service struct {
	repo acmeAccountRepository
}

func NewService(repo acmeAccountRepository) *Service {
	return &Service{repo: repo}
}

func (s *Service) List(ctx context.Context, req *dtos.ACMEAccountListReq) (*dtos.ACMEAccountListResp, error) {
	page := 1
	perPage := 15
	ca := ""
	if req != nil {
		page = req.Page
		perPage = req.PerPage
		ca = req.CA
	}
	if page < 1 {
		page = 1
	}
	if perPage < 1 {
		perPage = 15
	}
	if perPage > 100 {
		perPage = 100
	}

	accounts, total, err := s.repo.List(ctx, page, perPage, ca)
	if err != nil {
		return nil, fmt.Errorf("failed to list acme accounts: %w", err)
	}

	items := make([]*dtos.ACMEAccountView, 0, len(accounts))
	for _, account := range accounts {
		items = append(items, toView(account))
	}
	return &dtos.ACMEAccountListResp{
		Items:      items,
		TotalItems: total,
		Page:       page,
		PerPage:    perPage,
	}, nil
}

func (s *Service) Create(ctx context.Context, req *dtos.ACMEAccountCreateReq) (*dtos.ACMEAccountCreateResp, error) {
	if req == nil {
		return nil, domain.NewError(400, "request body is empty")
	}

	account, err := certacme.ImportACMEAccount(ctx, &certacme.ImportACMEAccountOptions{
		CA:            req.CA,
		ACMEDirUrl:    req.ACMEDirUrl,
		PrivateKeyPem: req.PrivateKey,
		Email:         req.Email,
	})
	if err != nil {
		return nil, err
	}

	return &dtos.ACMEAccountCreateResp{ACMEAccountView: *toView(account)}, nil
}

func (s *Service) ExportKey(ctx context.Context, req *dtos.ACMEAccountExportKeyReq) (*dtos.ACMEAccountExportKeyResp, error) {
	account, err := s.repo.GetById(ctx, req.AccountId)
	if err != nil {
		return nil, err
	}

	return &dtos.ACMEAccountExportKeyResp{PrivateKey: account.PrivateKey}, nil
}

func (s *Service) RotateKey(ctx context.Context, req *dtos.ACMEAccountRotateKeyReq) (*dtos.ACMEAccountRotateKeyResp, error) {
	account, err := certacme.RotateACMEAccountKey(ctx, req.AccountId)
	if err != nil {
		return nil, err
	}
	return &dtos.ACMEAccountRotateKeyResp{ACMEAccountView: *toView(account), PrivateKey: account.PrivateKey}, nil
}

func toView(model *domain.ACMEAccount) *dtos.ACMEAccountView {
	if model == nil {
		return nil
	}
	return &dtos.ACMEAccountView{
		Id:               model.Id,
		CA:               model.CA,
		Email:            model.Email,
		ACMEDirectoryUrl: model.ACMEDirectoryUrl,
		ACMEAccountUrl:   model.ACMEAccountUrl,
		CreatedAt:        model.CreatedAt,
		UpdatedAt:        model.UpdatedAt,
	}
}
