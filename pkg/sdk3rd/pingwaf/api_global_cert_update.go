package pingwaf

import (
	"fmt"
	"net/http"
)

func (c *Client) UpdateGlobalCertificate(req *GlobalCertificateRequest, certID string) (*GlobalCertificateResponse, error) {
	httpreq, err := c.newRequest(http.MethodPut, fmt.Sprintf("/api/v1/certificates/%s", certID))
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
