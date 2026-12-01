package pluginhost

import (
	"bytes"
	"crypto/sha256"
	"fmt"
	"image"
	"image/png"
	"io"
	"net/http"
	"strconv"
	"strings"
	"testing"
	"time"

	"github.com/certimate-go/certimate/pkg/plugin"
)

func TestOfficialIconCachesVerifiedBytesUntilApprovalChanges(t *testing.T) {
	const provider = "example"
	indexURL := plugin.OfficialMarketDefaultBase + plugin.OfficialMarketIndexPath
	var picture bytes.Buffer
	if err := png.Encode(&picture, image.NewRGBA(image.Rect(0, 0, 2, 2))); err != nil {
		t.Fatal(err)
	}
	body := picture.Bytes()
	digest := fmt.Sprintf("%x", sha256.Sum256(body))
	iconURL := strings.TrimSuffix(indexURL, "/index.json") + "/market/icons/" + digest + ".png"
	upstream := 0
	service := NewMarketService(MarketConfig{
		IndexURL: indexURL,
		CatalogTransport: sourceRoundTripper(func(req *http.Request) (*http.Response, error) {
			if req.URL.String() != iconURL {
				t.Fatalf("unexpected upstream request: %s", req.URL)
			}
			upstream++
			return &http.Response{StatusCode: http.StatusOK, Header: http.Header{}, Body: io.NopCloser(bytes.NewReader(body))}, nil
		}),
	})
	catalog := service.official
	catalog.cachedAt = time.Now()
	catalog.syncInfo.OfficialMirror = indexURL
	catalog.syncInfo.OfficialState = &plugin.OfficialIndexState{Epoch: 1, Generation: 1}
	catalog.syncInfo.OfficialExpiresAt = catalog.cachedAt.Add(time.Hour)
	catalog.cache = []*plugin.MarketManifest{{
		Manifest: plugin.Manifest{ProviderType: provider, Version: "1.0.0"},
		Detail:   &plugin.MarketDetailRef{SHA256: "detail"},
		Official: &plugin.OfficialMarketRelease{Icon: &plugin.OfficialMarketIcon{SHA256: digest, Format: "png"}},
	}}

	for range 2 {
		icon, format, err := service.OfficialIcon(t.Context(), provider, digest)
		if err != nil || format != "png" || !bytes.Equal(icon, body) {
			t.Fatalf("verified icon lookup failed: %v", err)
		}
	}
	if upstream != 1 {
		t.Fatalf("verified icon was downloaded %d times; want 1", upstream)
	}

	catalog.cache = nil
	if _, _, err := service.OfficialIcon(t.Context(), provider, digest); err == nil || upstream != 1 {
		t.Fatalf("cached icon survived catalog removal: %v, downloads=%d", err, upstream)
	}
}

func TestOfficialIconCacheEvictsLeastRecentlyUsed(t *testing.T) {
	cache := newOfficialIconCache()
	for i := range officialIconCacheEntries {
		cache.put(strconv.Itoa(i), officialIcon{format: "png"})
	}
	if _, ok := cache.get("0"); !ok {
		t.Fatal("entry was evicted before the cache was full")
	}
	cache.put("overflow", officialIcon{format: "png"})
	if _, ok := cache.get("1"); ok {
		t.Fatal("least recently used entry survived eviction")
	}
	if _, ok := cache.get("0"); !ok {
		t.Fatal("recently used entry was evicted")
	}
}
