package pingwaf

type GlobalCertificateRequest struct {
	CertPem string `json:"cert_pem"`
	KeyPem  string `json:"key_pem"`
}

type GlobalCertificateResponse struct {
	ID                string `json:"id"`
	SiteID            string `json:"site_id,omitempty"`
	Domain            string `json:"domain"`
	Issuer            string `json:"issuer,omitempty"`
	NotBefore         string `json:"not_before,omitempty"`
	ExpiresAt         string `json:"expires_at,omitempty"`
	AutoRenew         bool   `json:"auto_renew"`
	AcmeEmail         string `json:"acme_email,omitempty"`
	AcmeChallengeType string `json:"acme_challenge_type,omitempty"`
	AcmeDnsProvider   string `json:"acme_dns_provider,omitempty"`
	AcmeDnsConfig     string `json:"acme_dns_config,omitempty"`
	AcmeIssuerAgentId string `json:"acme_issuer_agent_id,omitempty"`
	Status            string `json:"status"`
	Relation          string `json:"relation"`
	BoundSites        []*struct {
		Domain string `json:"domain,omitempty"`
		ID     string `json:"id,omitempty"`
	} `json:"bound_sites"`
	BoundCount     int      `json:"bound_count"`
	FailureReason  string   `json:"failure_reason,omitempty"`
	HasCertificate bool     `json:"has_certificate"`
	HasPrivateKey  bool     `json:"has_private_key"`
	Warnings       []string `json:"warnings,omitempty"`
	CreatedAt      string   `json:"created_at"`
	UpdatedAt      string   `json:"updated_at"`
}

type GlobalCertificateListItem struct {
	GlobalCertificateResponse
	SiteName   string `json:"site_name"`
	SiteDomain string `json:"site_domain"`
}
