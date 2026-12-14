package godaddy

import (
	"context"
	"fmt"
	"net/http"
	"net/url"
)

type CreateDNSRecordRequest struct {
	Name *string `json:"name,omitempty"`
	Type *string `json:"type,omitempty"`
	Data *string `json:"data,omitempty"`
	TTL  *int    `json:"ttl,omitempty"`
}

type CreateDNSRecordResponse DNSRecord

func (c *Client) CreateDNSRecord(zone string, req *CreateDNSRecordRequest) (*CreateDNSRecordResponse, error) {
	return c.CreateDNSRecordWithContext(context.Background(), zone, req)
}

// REF: https://developer.godaddy.com/en/docs/references/rest/domains/v3/create-dns-record
func (c *Client) CreateDNSRecordWithContext(ctx context.Context, zone string, req *CreateDNSRecordRequest) (*CreateDNSRecordResponse, error) {
	if zone == "" {
		return nil, fmt.Errorf("sdkerr: bad request: unset zone")
	}

	httpreq, err := c.newRequest(http.MethodPost, fmt.Sprintf("/domains/zones/%s/dns-records", url.PathEscape(zone)))
	if err != nil {
		return nil, err
	} else {
		httpreq.SetBody(req)
		httpreq.SetContext(ctx)
	}

	result := &CreateDNSRecordResponse{}
	if _, err := c.doRequestWithResult(httpreq, result); err != nil {
		return result, err
	}

	return result, nil
}
