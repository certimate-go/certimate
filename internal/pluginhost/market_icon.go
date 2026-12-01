package pluginhost

import (
	"bytes"
	"container/list"
	"context"
	"crypto/sha256"
	"fmt"
	"image"
	_ "image/jpeg"
	_ "image/png"
	"io"
	"log/slog"
	"net/http"
	"strings"
	"sync"

	"github.com/certimate-go/certimate/pkg/plugin"
)

const (
	officialIconMaxBytes     = 256 << 10
	officialIconCacheEntries = 128
)

type officialIcon struct {
	body   []byte
	format string
}

type officialIconCache struct {
	mu      sync.Mutex
	items   map[string]*list.Element
	recency *list.List
}

type officialIconCacheEntry struct {
	key  string
	icon officialIcon
}

func newOfficialIconCache() *officialIconCache {
	return &officialIconCache{items: make(map[string]*list.Element), recency: list.New()}
}

func (c *officialIconCache) get(key string) (officialIcon, bool) {
	c.mu.Lock()
	defer c.mu.Unlock()
	element, ok := c.items[key]
	if !ok {
		return officialIcon{}, false
	}
	c.recency.MoveToFront(element)
	return element.Value.(*officialIconCacheEntry).icon, true
}

func (c *officialIconCache) put(key string, icon officialIcon) {
	c.mu.Lock()
	defer c.mu.Unlock()
	if element, ok := c.items[key]; ok {
		c.recency.MoveToFront(element)
		return
	}
	c.items[key] = c.recency.PushFront(&officialIconCacheEntry{key: key, icon: icon})
	if c.recency.Len() > officialIconCacheEntries {
		oldest := c.recency.Back()
		c.recency.Remove(oldest)
		delete(c.items, oldest.Value.(*officialIconCacheEntry).key)
	}
}

func (s *marketCatalog) officialIconURL(manifest *plugin.MarketManifest) string {
	if manifest.Official == nil || manifest.Official.Icon == nil {
		return ""
	}
	revision := sha256.Sum256([]byte(s.indexURL))
	return fmt.Sprintf("/api/plugin/market/official/icon/%s/%s?mirror=%x", manifest.ProviderType, manifest.Official.Icon.SHA256, revision[:8])
}

func (s *MarketService) OfficialIcon(ctx context.Context, provider, digest string) (_ []byte, _ string, err error) {
	var mirrorURL string
	var upstreamStatus int
	defer func() {
		if err == nil {
			return
		}
		attrs := []slog.Attr{slog.String("provider", provider), slog.Any("error", err)}
		if mirrorURL != "" {
			attrs = append(attrs, slog.String("mirror_url", mirrorURL))
		}
		if upstreamStatus != 0 {
			attrs = append(attrs, slog.Int("upstream_status", upstreamStatus))
		}
		s.logger.LogAttrs(ctx, slog.LevelWarn, "market: official icon load failed", attrs...)
	}()

	if plugin.ValidateProviderType(provider) != nil || !validDetailSHA(digest) {
		return nil, "", fmt.Errorf("market: invalid icon reference")
	}
	catalog, release, err := s.leaseSource(ctx, plugin.OfficialMarketSource().ID)
	if err != nil {
		return nil, "", err
	}
	defer release()
	catalog.mu.RLock()
	var selected *plugin.MarketManifest
	verified := catalog.canInstallFromCatalogLocked()
	if verified {
		for _, row := range catalog.cache {
			if row.ProviderType == provider && row.Official != nil && row.Official.Icon != nil && row.Official.Icon.SHA256 == digest {
				selected = row
				break
			}
		}
	}
	catalog.mu.RUnlock()
	if !verified {
		return nil, "", fmt.Errorf("market: official icon requires a current verified catalog")
	}
	if selected == nil {
		return nil, "", fmt.Errorf("market: icon is not in the verified catalog for this mirror")
	}
	icon := selected.Official.Icon
	cacheKey := catalog.indexURL + "|" + digest + "." + icon.Format
	if cached, ok := s.icons.get(cacheKey); ok {
		if !catalog.stillApproves(selected) {
			return nil, "", fmt.Errorf("market: official icon is no longer in the verified catalog")
		}
		return cached.body, cached.format, nil
	}
	indexDirectory, ok := strings.CutSuffix(catalog.indexURL, "/index.json")
	if !ok {
		return nil, "", fmt.Errorf("market: invalid official index path")
	}
	iconPath := "/market/icons/" + digest + "." + icon.Format
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, indexDirectory+iconPath, nil)
	if err != nil {
		return nil, "", err
	}
	req.Header.Set("Accept-Encoding", "identity")
	mirrorURL = req.URL.Redacted()
	client := *catalog.httpClient
	if catalog.indexURL == plugin.OfficialMarketJSDelivrBase+plugin.OfficialMarketIndexPath {
		githubIconURL := plugin.GitHubRawBase + "/certimate-go/plugins/HEAD/registry" + iconPath
		client.CheckRedirect = func(redirect *http.Request, via []*http.Request) error {
			if len(via) == 1 && redirect.URL.String() == githubIconURL {
				return nil
			}
			return catalogRedirect(redirect, via)
		}
	}
	resp, err := client.Do(req)
	if resp != nil {
		upstreamStatus = resp.StatusCode
	}
	if err != nil {
		return nil, "", err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return nil, "", fmt.Errorf("market: icon unavailable")
	}
	if resp.ContentLength > officialIconMaxBytes {
		return nil, "", fmt.Errorf("market: official icon exceeds size limit")
	}
	body, err := io.ReadAll(io.LimitReader(resp.Body, officialIconMaxBytes+1))
	if err != nil {
		return nil, "", fmt.Errorf("market: read official icon: %w", err)
	}
	if len(body) > officialIconMaxBytes {
		return nil, "", fmt.Errorf("market: official icon exceeds size limit")
	}
	if fmt.Sprintf("%x", sha256.Sum256(body)) != digest {
		return nil, "", fmt.Errorf("market: official icon checksum mismatch")
	}
	dimensions, format, err := image.DecodeConfig(bytes.NewReader(body))
	if err != nil {
		return nil, "", fmt.Errorf("market: read official icon format: %w", err)
	}
	if format != icon.Format || dimensions.Width < 1 || dimensions.Height < 1 ||
		dimensions.Width > 1024 || dimensions.Height > 1024 {
		return nil, "", fmt.Errorf("market: invalid official icon format or dimensions")
	}
	if _, _, err := image.Decode(bytes.NewReader(body)); err != nil {
		return nil, "", fmt.Errorf("market: decode official icon: %w", err)
	}
	if !catalog.stillApproves(selected) {
		return nil, "", fmt.Errorf("market: official icon is no longer in the verified catalog")
	}
	s.icons.put(cacheKey, officialIcon{body: body, format: format})
	return body, format, nil
}
