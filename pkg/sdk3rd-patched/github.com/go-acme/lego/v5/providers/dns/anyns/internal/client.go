package internal

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strings"
	"time"
)

const defaultBaseURL = "https://anyns.io"

// Client the AnyNS API client.
type Client struct {
	apiToken string

	BaseURL    *url.URL
	HTTPClient *http.Client
}

// NewClient creates a new Client.
func NewClient(apiToken string) (*Client, error) {
	if apiToken == "" {
		return nil, errors.New("api token missing")
	}

	baseURL, err := url.Parse(defaultBaseURL)
	if err != nil {
		return nil, fmt.Errorf("parse base url: %w", err)
	}

	return &Client{
		apiToken: apiToken,
		BaseURL:  baseURL,
		HTTPClient: &http.Client{
			Timeout: 30 * time.Second,
		},
	}, nil
}

// Present creates the ACME challenge TXT record.
// REF: https://anyns.io/docs/api
func (c *Client) Present(ctx context.Context, fqdn, value string) error {
	return c.acme(ctx, "present", fqdn, value)
}

// Cleanup removes the ACME challenge TXT record.
// REF: https://anyns.io/docs/api
func (c *Client) Cleanup(ctx context.Context, fqdn, value string) error {
	return c.acme(ctx, "cleanup", fqdn, value)
}

func (c *Client) acme(ctx context.Context, action, fqdn, value string) error {
	endpoint := c.BaseURL.JoinPath("api", "dns", "acme", action)

	payload := struct {
		FQDN  string `json:"fqdn"`
		Value string `json:"value"`
	}{
		FQDN:  fqdn,
		Value: value,
	}

	req, err := newJSONRequest(ctx, http.MethodPost, endpoint, payload)
	if err != nil {
		return err
	}

	req.Header.Set("Authorization", "Bearer "+c.apiToken)

	resp, err := c.HTTPClient.Do(req)
	if err != nil {
		return err
	}

	defer func() { _ = resp.Body.Close() }()

	raw, err := io.ReadAll(resp.Body)
	if err != nil {
		return err
	}

	// The ACME endpoints always answer with HTTP 200 and report failures as protocol literals.
	var response APIResponse

	err = json.Unmarshal(raw, &response)
	if err != nil {
		return fmt.Errorf("unexpected response: %s", strings.TrimSpace(string(raw)))
	}

	if response.Code != 200 {
		return fmt.Errorf("%s: %s", response.Error, response.Message)
	}

	return nil
}

func newJSONRequest(ctx context.Context, method string, endpoint *url.URL, payload any) (*http.Request, error) {
	buf := new(bytes.Buffer)

	if payload != nil {
		err := json.NewEncoder(buf).Encode(payload)
		if err != nil {
			return nil, fmt.Errorf("failed to create request JSON body: %w", err)
		}
	}

	req, err := http.NewRequestWithContext(ctx, method, endpoint.String(), buf)
	if err != nil {
		return nil, fmt.Errorf("unable to create request: %w", err)
	}

	req.Header.Set("Accept", "application/json")

	if payload != nil {
		req.Header.Set("Content-Type", "application/json")
	}

	return req, nil
}
