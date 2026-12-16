package anyns

import (
	"fmt"
	"time"

	"github.com/certimate-go/certimate/pkg/sdk3rd-patched/github.com/go-acme/lego/v5/providers/dns/anyns"

	"github.com/certimate-go/certimate/pkg/core"
)

type ChallengerConfig struct {
	AuthMethod            string `json:"authMethod"`
	ApiToken              string `json:"apiToken"`
	DnsPropagationTimeout int    `json:"dnsPropagationTimeout,omitempty"`
	DnsTTL                int    `json:"dnsTTL,omitempty"`
}

func NewChallenger(config *ChallengerConfig) (core.ACMEChallenger, error) {
	if config == nil {
		return nil, fmt.Errorf("the configuration of the acme challenge provider is nil")
	}

	providerConfig := anyns.NewDefaultConfig()
	switch config.AuthMethod {
	case AUTH_METHOD_ACMETOKEN:
		providerConfig.Token = config.ApiToken
	default:
		return nil, fmt.Errorf("unsupported auth method '%s'", config.AuthMethod)
	}

	if config.DnsPropagationTimeout != 0 {
		providerConfig.PropagationTimeout = time.Duration(config.DnsPropagationTimeout) * time.Second
	}
	if config.DnsTTL != 0 {
		providerConfig.TTL = config.DnsTTL
	}

	provider, err := anyns.NewDNSProviderConfig(providerConfig)
	if err != nil {
		return nil, err
	}

	return provider, nil
}
