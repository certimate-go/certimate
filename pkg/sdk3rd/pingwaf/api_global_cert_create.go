package pingwaf

import "net/http"

func (c *Client) CreateGlobalCertificate(req *GlobalCertificateRequest) (*GlobalCertificateResponse, error) {
	httpreq, err := c.newRequest(http.MethodPost, "/api/v1/certificates")
	if err != nil {
		return nil, err
	}

	httpreq.SetBody(req)

	result := &GlobalCertificateResponse{}
	if _, err := c.doRequestWithResult(httpreq, result); err != nil {
		return result, err
	}

	return result, nil
}
