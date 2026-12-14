package godaddy

type DNSRecord struct {
	RecordID string `json:"recordId"`
	Name     string `json:"name"`
	Type     string `json:"type"`
	Data     string `json:"data"`
	TTL      int    `json:"ttl"`
}
