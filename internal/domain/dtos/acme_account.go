package dtos

import (
	"time"

	"github.com/certimate-go/certimate/internal/domain"
)

type ACMEAccountView struct {
	Id               string    `json:"id"`
	CA               string    `json:"ca"`
	Email            string    `json:"email"`
	ACMEDirectoryUrl string    `json:"acmeDirUrl"`
	ACMEAccountUrl   string    `json:"acmeAcctUrl"`
	CreatedAt        time.Time `json:"created"`
	UpdatedAt        time.Time `json:"updated"`
}

type ACMEAccountListReq struct {
	Page    int    `json:"-"`
	PerPage int    `json:"-"`
	CA      string `json:"-"`
}

type ACMEAccountListResp struct {
	Items      []*ACMEAccountView `json:"items"`
	TotalItems int64              `json:"totalItems"`
	Page       int                `json:"page"`
	PerPage    int                `json:"perPage"`
}

type ACMEAccountCreateReq struct {
	CA         string `json:"ca"`
	Email      string `json:"email,omitempty"`
	PrivateKey string `json:"privateKey"`
	ACMEDirUrl string `json:"acmeDirUrl,omitempty"`
}

type ACMEAccountCreateResp struct {
	ACMEAccountView `json:",inline"`
}

type ACMEAccountExportKeyReq struct {
	AccountId string `json:"accountId"`
}

type ACMEAccountExportKeyResp struct {
	PrivateKey string `json:"privateKey"`
}

type ACMEAccountRotateKeyReq struct {
	AccountId string `json:"accountId"`
}

type ACMEAccountRotateKeyResp struct {
	ACMEAccountView `json:",inline"`
	PrivateKey      string `json:"privateKey"`
}

type DNSPersistPrepareReq struct {
	Domains            []string       `json:"domains"`
	ContactEmail       string         `json:"contactEmail"`
	CAProvider         string         `json:"caProvider"`
	CAProviderAccessId string         `json:"caProviderAccessId"`
	CAProviderConfig   map[string]any `json:"caProviderConfig"`
	KeyAlgorithm       string         `json:"keyAlgorithm"`
	ACMEProfile        string         `json:"acmeProfile"`
	Nameservers        []string       `json:"nameservers"`
}

type DNSPersistPrepareResp struct {
	AccountId  string                    `json:"accountId"`
	AccountUrl string                    `json:"accountUrl"`
	Records    []domain.DNSPersistRecord `json:"records"`
}

type DNSPersistCheckReq struct {
	Records     []domain.DNSPersistRecord `json:"records"`
	Nameservers []string                  `json:"nameservers"`
}

type DNSPersistCheckResp struct {
	Ready   bool                            `json:"ready"`
	Records []domain.DNSPersistRecordStatus `json:"records"`
}
