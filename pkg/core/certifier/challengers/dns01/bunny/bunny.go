package bunny

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"strings"
	"time"

	"github.com/go-acme/lego/v5/challenge"
	"github.com/go-acme/lego/v5/challenge/dns01"
	legobunny "github.com/go-acme/lego/v5/providers/dns/bunny"
	"github.com/nrdcg/bunny-go"
	"github.com/samber/lo"
	"golang.org/x/net/publicsuffix"

	"github.com/certimate-go/certimate/pkg/core"
)

type ChallengerConfig struct {
	ApiKey                string `json:"apiKey"`
	DnsPropagationTimeout int    `json:"dnsPropagationTimeout,omitempty"`
	DnsTTL                int    `json:"dnsTTL,omitempty"`
}

var _ challenge.ProviderTimeout = (*challenger)(nil)

type challenger struct {
	config *legobunny.Config
	zones  *bunny.DNSZoneService
}

func NewChallenger(config *ChallengerConfig) (core.ACMEChallenger, error) {
	if config == nil {
		return nil, fmt.Errorf("the configuration of the acme challenge provider is nil")
	}
	if config.ApiKey == "" {
		return nil, fmt.Errorf("bunny: credentials missing")
	}

	providerConfig := legobunny.NewDefaultConfig()
	if config.DnsPropagationTimeout != 0 {
		providerConfig.PropagationTimeout = time.Duration(config.DnsPropagationTimeout) * time.Second
	}
	if config.DnsTTL != 0 {
		providerConfig.TTL = config.DnsTTL
	}

	if providerConfig.TTL < 60 {
		return nil, fmt.Errorf("bunny: invalid TTL, TTL (%d) must be at least 60", providerConfig.TTL)
	}

	client := bunny.NewClient(config.ApiKey, bunny.WithHTTPClient(providerConfig.HTTPClient))
	return &challenger{config: providerConfig, zones: client.DNSZone}, nil
}

func (c *challenger) Timeout() (time.Duration, time.Duration) {
	return c.config.PropagationTimeout, c.config.PollingInterval
}

func (c *challenger) Present(ctx context.Context, domain, _, keyAuth string) error {
	info := dns01.GetChallengeInfo(ctx, domain, keyAuth)
	zoneID, name, err := c.resolveZone(ctx, info.EffectiveFQDN)
	if err != nil {
		return err
	}

	_, err = c.zones.AddDNSRecord(ctx, zoneID, &bunny.AddOrUpdateDNSRecordOptions{
		Type:  lo.ToPtr(bunny.DNSRecordTypeTXT),
		Name:  &name,
		Value: &info.Value,
		TTL:   lo.ToPtr(int32(c.config.TTL)),
	})
	if err != nil {
		return fmt.Errorf("bunny: failed to add TXT record for %s: %w", info.EffectiveFQDN, err)
	}
	return nil
}

func (c *challenger) CleanUp(ctx context.Context, domain, _, keyAuth string) error {
	info := dns01.GetChallengeInfo(ctx, domain, keyAuth)
	zoneID, name, err := c.resolveZone(ctx, info.EffectiveFQDN)
	if err != nil {
		return err
	}

	zone, err := c.zones.Get(ctx, zoneID)
	if err != nil {
		return fmt.Errorf("bunny: failed to get zone %d: %w", zoneID, err)
	}
	for _, record := range zone.Records {
		if lo.FromPtr(record.Type) != bunny.DNSRecordTypeTXT || lo.FromPtr(record.Name) != name || lo.FromPtr(record.Value) != info.Value {
			continue
		}
		if record.ID == nil {
			return fmt.Errorf("bunny: missing TXT record ID for %s", info.EffectiveFQDN)
		}
		if err := c.zones.DeleteDNSRecord(ctx, zoneID, *record.ID); err != nil {
			return fmt.Errorf("bunny: failed to delete TXT record for %s: %w", info.EffectiveFQDN, err)
		}
		return nil
	}
	return fmt.Errorf("bunny: could not find TXT record for %s", info.EffectiveFQDN)
}

func (c *challenger) resolveZone(ctx context.Context, fqdn string) (int64, string, error) {
	fqdn = dns01.UnFqdn(fqdn)
	suffix, _ := publicsuffix.PublicSuffix(fqdn)
	var forbidden error
	for candidate := range dns01.UnFqdnDomainsSeq(fqdn) {
		if candidate == suffix {
			break
		}

		zone, err := c.zones.Resolve(ctx, candidate)
		if err == nil {
			if zone.ID == nil {
				return 0, "", fmt.Errorf("bunny: missing zone ID for %s", candidate)
			}
			name := dns01.UnFqdn(strings.TrimSuffix(fqdn, candidate))
			return *zone.ID, name, nil
		}

		var httpErr *bunny.HTTPError
		if errors.As(err, &httpErr) {
			switch httpErr.StatusCode {
			case http.StatusForbidden:
				forbidden = err
				continue
			case http.StatusNotFound:
				continue
			}
		}
		return 0, "", fmt.Errorf("bunny: failed to resolve zone %s: %w", candidate, err)
	}
	if forbidden != nil {
		return 0, "", fmt.Errorf("bunny: failed to resolve zone for %s: %w", fqdn, forbidden)
	}
	return 0, "", fmt.Errorf("bunny: could not find zone for %s", fqdn)
}
