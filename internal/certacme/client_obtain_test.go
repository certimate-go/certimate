package certacme

import (
	"context"
	"testing"
	"time"

	"github.com/go-acme/lego/v5/challenge"
	"github.com/go-acme/lego/v5/challenge/dns01"
)

type stubDNS01Provider struct{}

func (p *stubDNS01Provider) Present(ctx context.Context, domain, token, keyAuth string) error {
	return nil
}

func (p *stubDNS01Provider) CleanUp(ctx context.Context, domain, token, keyAuth string) error {
	return nil
}

type stubTimeoutDNS01Provider struct {
	stubDNS01Provider
	interval time.Duration
}

func (p *stubTimeoutDNS01Provider) Timeout() (time.Duration, time.Duration) {
	return 10 * time.Second, p.interval
}

func TestDns01ProviderWithTimeout(t *testing.T) {
	t.Run("provider without timeout support", func(t *testing.T) {
		p := &dns01ProviderWithTimeout{Provider: &stubDNS01Provider{}, timeout: 300 * time.Second}
		timeout, interval := p.Timeout()
		if timeout != 300*time.Second {
			t.Errorf("expected timeout 300s, got %s", timeout)
		}
		if interval != dns01.DefaultPollingInterval {
			t.Errorf("expected default interval %s, got %s", dns01.DefaultPollingInterval, interval)
		}
	})

	t.Run("provider with timeout support keeps its interval", func(t *testing.T) {
		p := &dns01ProviderWithTimeout{Provider: &stubTimeoutDNS01Provider{interval: 5 * time.Second}, timeout: 300 * time.Second}
		timeout, interval := p.Timeout()
		if timeout != 300*time.Second {
			t.Errorf("expected timeout 300s, got %s", timeout)
		}
		if interval != 5*time.Second {
			t.Errorf("expected interval 5s, got %s", interval)
		}
	})

	var _ challenge.ProviderTimeout = (*dns01ProviderWithTimeout)(nil)
}
