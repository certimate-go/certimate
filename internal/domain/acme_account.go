package domain

import (
	"crypto"

	"github.com/go-acme/lego/v5/acme"

	xcert "github.com/certimate-go/certimate/pkg/utils/cert"
)

const CollectionNameACMEAccount = "acme_accounts"

type ACMEAccount struct {
	Meta
	CA               string        `db:"ca"          json:"ca"`
	Email            string        `db:"email"       json:"email"`
	PrivateKey       string        `db:"privateKey"  json:"privateKey"`
	ACMEDirectoryUrl string        `db:"acmeDirUrl"  json:"acmeDirUrl"`
	ACMEAccountUrl   string        `db:"acmeAcctUrl" json:"acmeAcctUrl"`
	ResourceObject   *acme.Account `db:"resourceObj" json:"resourceObj"`
	EABKid           string        `db:"eabKid"      json:"eabKid,omitempty"` // 注册账户时实际使用的 ACME EAB KID（未使用 EAB 或早期版本注册的账户为空）
}

func (a *ACMEAccount) GetEmail() string {
	return a.Email
}

func (a *ACMEAccount) GetRegistration() *acme.ExtendedAccount {
	if a.ResourceObject == nil {
		return nil
	}

	return &acme.ExtendedAccount{
		Account:  *a.ResourceObject,
		Location: a.ACMEAccountUrl,
	}
}

func (a *ACMEAccount) GetPrivateKey() crypto.Signer {
	if a.PrivateKey == "" {
		return nil
	}

	rs, _ := xcert.ParsePrivateKeyFromPEM(a.PrivateKey)
	return rs.(crypto.Signer)
}
