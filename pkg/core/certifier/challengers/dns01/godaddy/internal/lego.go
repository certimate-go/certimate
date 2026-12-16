package internal

import (
	"context"
	"fmt"
	"sync"
	"time"

	"github.com/go-acme/lego/v5/challenge"
	"github.com/go-acme/lego/v5/challenge/dns01"
	"github.com/go-acme/lego/v5/platform/env"
	"github.com/samber/lo"

	godaddysdk3 "github.com/certimate-go/certimate/pkg/sdk3rd/godaddy/v3"
)

const (
	envNamespace = "GODADDYV3_"

	EnvPersonalAccessToken = envNamespace + "PERSONAL_ACCESS_TOKEN"

	EnvTTL                = envNamespace + "TTL"
	EnvPropagationTimeout = envNamespace + "PROPAGATION_TIMEOUT"
	EnvPollingInterval    = envNamespace + "POLLING_INTERVAL"
	EnvHTTPTimeout        = envNamespace + "HTTP_TIMEOUT"
)

// The GoDaddy API rejects records whose TTL is less than 600 seconds.
const minTTL = 600

var _ challenge.ProviderTimeout = (*DNSProvider)(nil)

type Config struct {
	PersonalAccessToken string

	TTL                int
	PropagationTimeout time.Duration
	PollingInterval    time.Duration
	HTTPTimeout        time.Duration
}

// 这里有意不使用 lego 提供的 goddayv3 实现，
// 因为它需要升级 golang 版本。
// TODO: remove on v0.5
type DNSProvider struct {
	config *Config
	client *godaddysdk3.Client

	recordIDs   map[string]string // Key: ChallengeToken; Value: RecordID
	recordIDsMu sync.Mutex
}

func NewDefaultConfig() *Config {
	return &Config{
		TTL:                env.GetOrDefaultInt(EnvTTL, minTTL),
		PropagationTimeout: env.GetOrDefaultSecond(EnvPropagationTimeout, 120*time.Second),
		PollingInterval:    env.GetOrDefaultSecond(EnvPollingInterval, dns01.DefaultPollingInterval),
		HTTPTimeout:        env.GetOrDefaultSecond(EnvHTTPTimeout, 30*time.Second),
	}
}

func NewDNSProvider() (*DNSProvider, error) {
	values, err := env.Get(EnvPersonalAccessToken)
	if err != nil {
		return nil, fmt.Errorf("godaddyv3: %w", err)
	}

	config := NewDefaultConfig()
	config.PersonalAccessToken = values[EnvPersonalAccessToken]

	return NewDNSProviderConfig(config)
}

func NewDNSProviderConfig(config *Config) (*DNSProvider, error) {
	if config == nil {
		return nil, fmt.Errorf("godaddyv3: the configuration of the DNS provider is nil")
	}

	if config.TTL < minTTL {
		return nil, fmt.Errorf("godaddyv3: invalid TTL, TTL (%d) must be greater than or equal to %d", config.TTL, minTTL)
	}

	client, err := godaddysdk3.NewClient(
		godaddysdk3.WithPersonalAccessToken(config.PersonalAccessToken),
	)
	if err != nil {
		return nil, fmt.Errorf("godaddyv3: %w", err)
	} else {
		client.SetTimeout(config.HTTPTimeout)
	}

	return &DNSProvider{
		config:      config,
		client:      client,
		recordIDs:   make(map[string]string),
		recordIDsMu: sync.Mutex{},
	}, nil
}

func (d *DNSProvider) Present(ctx context.Context, domain, token, keyAuth string) error {
	info := dns01.GetChallengeInfo(ctx, domain, keyAuth)

	authZone, err := dns01.DefaultClient().FindZoneByFqdn(ctx, info.EffectiveFQDN)
	if err != nil {
		return fmt.Errorf("godaddyv3: could not find zone for domain %q: %w", domain, err)
	}

	subDomain, err := dns01.ExtractSubDomain(info.EffectiveFQDN, authZone)
	if err != nil {
		return fmt.Errorf("godaddyv3: %w", err)
	}

	response, err := d.client.CreateDNSRecordWithContext(ctx, dns01.UnFqdn(authZone), &godaddysdk3.CreateDNSRecordRequest{
		Name: lo.ToPtr(subDomain),
		Type: lo.ToPtr("TXT"),
		Data: lo.ToPtr(info.Value),
		TTL:  lo.ToPtr(d.config.TTL),
	})
	if err != nil {
		return fmt.Errorf("godaddyv3: error when create record: %w", err)
	}

	d.recordIDsMu.Lock()
	d.recordIDs[token] = response.RecordID
	d.recordIDsMu.Unlock()

	return nil
}

func (d *DNSProvider) CleanUp(ctx context.Context, domain, token, keyAuth string) error {
	info := dns01.GetChallengeInfo(ctx, domain, keyAuth)

	authZone, err := dns01.DefaultClient().FindZoneByFqdn(ctx, info.EffectiveFQDN)
	if err != nil {
		return fmt.Errorf("godaddyv3: could not find zone for domain %q: %w", domain, err)
	}

	d.recordIDsMu.Lock()
	recordId, ok := d.recordIDs[token]
	d.recordIDsMu.Unlock()
	if !ok {
		return fmt.Errorf("godaddyv3: unknown record ID for '%s'", info.EffectiveFQDN)
	}

	if err := d.client.DeleteDNSRecordWithContext(ctx, dns01.UnFqdn(authZone), recordId); err != nil {
		return fmt.Errorf("godaddyv3: error when delete record: %w", err)
	}

	d.recordIDsMu.Lock()
	delete(d.recordIDs, token)
	d.recordIDsMu.Unlock()

	return nil
}

func (d *DNSProvider) Timeout() (timeout, interval time.Duration) {
	return d.config.PropagationTimeout, d.config.PollingInterval
}
