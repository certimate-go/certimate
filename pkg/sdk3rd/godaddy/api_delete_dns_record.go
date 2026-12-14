package godaddy

import (
	"context"
	"fmt"
	"net/http"
	"net/url"
)

func (c *Client) DeleteDNSRecord(zone string, recordID string) error {
	return c.DeleteDNSRecordWithContext(context.Background(), zone, recordID)
}

// REF: https://developer.godaddy.com/en/docs/references/rest/domains/v3/delete-dns-record
func (c *Client) DeleteDNSRecordWithContext(ctx context.Context, zone string, recordID string) error {
	if zone == "" {
		return fmt.Errorf("sdkerr: bad request: unset zone")
	}
	if recordID == "" {
		return fmt.Errorf("sdkerr: bad request: unset recordID")
	}

	httpreq, err := c.newRequest(http.MethodDelete, fmt.Sprintf("/domains/zones/%s/dns-records/%s", url.PathEscape(zone), url.PathEscape(recordID)))
	if err != nil {
		return err
	} else {
		httpreq.SetContext(ctx)
	}

	_, err = c.doRequest(httpreq)
	return err
}
