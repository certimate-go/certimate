package bitiful

import (
	"context"
	"net/http"
)

type UpdateCertRequest struct {
	CertName       *string `json:"cert_name,omitempty"`
	CertPrivateKey *string `json:"cert_private_key,omitempty"`
	CertContent    *string `json:"cert_content,omitempty"`
}

type UpdateCertResponse struct {
	sdkResponseBase

	CertId  string `json:"cert_id,omitempty"`
	Changed bool   `json:"changed,omitempty"`
}

func (c *Client) UpdateCert(req *UpdateCertRequest) (*UpdateCertResponse, error) {
	return c.UpdateCertWithContext(context.Background(), req)
}

func (c *Client) UpdateCertWithContext(ctx context.Context, req *UpdateCertRequest) (*UpdateCertResponse, error) {
	httpreq, err := c.newRequest(http.MethodPost, "/cert/update")
	if err != nil {
		return nil, err
	} else {
		httpreq.SetBody(req)
		httpreq.SetContext(ctx)
	}

	result := &UpdateCertResponse{}
	if _, err := c.doRequestWithResult(httpreq, result); err != nil {
		return result, err
	}

	return result, nil
}
