package godaddy

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func newTestClient(t *testing.T, handler http.HandlerFunc) *Client {
	t.Helper()

	server := httptest.NewServer(handler)
	t.Cleanup(server.Close)

	client, err := NewClient(WithPersonalAccessToken("test-token"))
	if err != nil {
		t.Fatalf("NewClient() returned an unexpected error: %v", err)
	}

	client.rc.SetBaseURL(server.URL + "/v3")
	return client
}

func ptr[T any](v T) *T { return &v }

func TestNewClientRequiresToken(t *testing.T) {
	if _, err := NewClient(); err == nil {
		t.Fatal("NewClient() without a token should return an error")
	}
}

func TestCreateDNSRecord(t *testing.T) {
	client := newTestClient(t, func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost || r.URL.Path != "/v3/domains/zones/example.com/dns-records" {
			t.Errorf("unexpected request: %s %s", r.Method, r.URL.Path)
		}
		if got := r.Header.Get("Authorization"); got != "Bearer test-token" {
			t.Errorf("Authorization header = %q", got)
		}

		body := make(map[string]any)
		if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
			t.Errorf("failed to decode request body: %v", err)
		}
		if body["name"] != "_acme-challenge.www" || body["type"] != "TXT" || body["data"] != "value" || body["ttl"] != float64(600) || len(body) != 4 {
			t.Errorf("unexpected request body: %v", body)
		}

		w.WriteHeader(http.StatusCreated)
		w.Write([]byte(`{"recordId":"Aad7oq","name":"_acme-challenge.www","type":"TXT","data":"value","ttl":600}`))
	})

	resp, err := client.CreateDNSRecord("example.com", &CreateDNSRecordRequest{
		Name: ptr("_acme-challenge.www"),
		Type: ptr("TXT"),
		Data: ptr("value"),
		TTL:  ptr(600),
	})
	if err != nil {
		t.Fatalf("CreateDNSRecord() returned an unexpected error: %v", err)
	}
	if resp.RecordID != "Aad7oq" {
		t.Errorf("RecordID = %q, want %q", resp.RecordID, "Aad7oq")
	}
}

func TestCreateDNSRecordReportsAPIError(t *testing.T) {
	client := newTestClient(t, func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusForbidden)
		w.Write([]byte(`{"name":"FORBIDDEN","message":"missing scope"}`))
	})

	_, err := client.CreateDNSRecord("example.com", &CreateDNSRecordRequest{})
	if err == nil || !strings.Contains(err.Error(), "403") || !strings.Contains(err.Error(), "missing scope") {
		t.Errorf("error = %v, want it to contain the status code and the API message", err)
	}
	if err != nil && strings.Contains(err.Error(), "test-token") {
		t.Errorf("error must not contain the token: %v", err)
	}
}

func TestDeleteDNSRecord(t *testing.T) {
	client := newTestClient(t, func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodDelete || r.URL.Path != "/v3/domains/zones/example.com/dns-records/Aad7oq" {
			t.Errorf("unexpected request: %s %s", r.Method, r.URL.Path)
		}

		w.WriteHeader(http.StatusNoContent)
	})

	if err := client.DeleteDNSRecord("example.com", "Aad7oq"); err != nil {
		t.Errorf("DeleteDNSRecord() returned an unexpected error: %v", err)
	}
	if err := client.DeleteDNSRecord("example.com", ""); err == nil {
		t.Error("DeleteDNSRecord() without a record ID should return an error")
	}
}
