package pingwaf

import (
	"net/http"
)

type UpdateSystemCertResponse struct {
	Certificate *struct {
		CommonName        string   `json:"common_name"`
		CreatedAt         string   `json:"created_at"`
		ExpiresInDays     int      `json:"expires_in_days"`
		FingerprintSHA256 string   `json:"fingerprint_sha256"`
		ID                string   `json:"id"`
		NotBefore         string   `json:"not_before"`
		NotAfter          string   `json:"not_after"`
		Sans              []string `json:"sans"`
		Serial            string   `json:"serial"`
		Source            string   `json:"source"`
		SubjectDN         string   `json:"subject_dn"`
	} `json:"certificate"`
	DefaultSans     []string `json:"default_sans"`
	Enabled         bool     `json:"enabled"`
	HasCertificate  bool     `json:"has_certificate"`
	MaxValidityDays int      `json:"max_validity_days"`
}

func (c *Client) UpdateSystemCertificate(req *GlobalCertificateRequest) (*UpdateSystemCertResponse, error) {
	httpreq, err := c.newRequest(http.MethodPut, "/api/v1/system/tls/certificate")
	if err != nil {
		return nil, err
	}

	httpreq.SetBody(req)

	result := &UpdateSystemCertResponse{}
	if _, err := c.doRequestWithResult(httpreq, result); err != nil {
		return result, err
	}

	return result, nil
}
