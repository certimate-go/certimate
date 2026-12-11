package pingwaf

import (
	"fmt"
	"net/http"

	qs "github.com/google/go-querystring/query"
)

type PageParams struct {
	Page     int `url:"page"`
	PageSize int `url:"page_size"`
}

type ListGlobalCertResponse struct {
	Items    []GlobalCertificateListItem `json:"items"`
	Page     int                         `json:"page"`
	PageSize int                         `json:"page_size"`
	Total    int                         `json:"total"`
}

func (c *Client) ListGlobalCertificates(req *PageParams) (*ListGlobalCertResponse, error) {
	params, _ := qs.Values(req)

	httpreq, err := c.newRequest(http.MethodGet, fmt.Sprintf("/api/v1/certificates?%s", params.Encode()))
	if err != nil {
		return nil, err
	}

	result := &ListGlobalCertResponse{}
	if _, err := c.doRequestWithResult(httpreq, result); err != nil {
		return result, err
	}

	return result, nil
}
