package internal

// APIResponse represents the response envelope of the ACME endpoints.
type APIResponse struct {
	Code    int    `json:"code"`
	Error   string `json:"error,omitempty"`
	Message string `json:"message,omitempty"`
}