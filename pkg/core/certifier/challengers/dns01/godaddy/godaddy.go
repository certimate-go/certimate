package godaddy

import (
	"fmt"
	"time"

	"github.com/go-acme/lego/v5/providers/dns/godaddy"

	"github.com/certimate-go/certimate/pkg/core"
	"github.com/certimate-go/certimate/pkg/core/certifier/challengers/dns01/godaddy/internal"
)

type ChallengerConfig struct {
	AuthMethod            string `json:"authMethod,omitempty"`
	ApiKey                string `json:"apiKey,omitempty"`
	ApiSecret             string `json:"apiSecret,omitempty"`
	PersonalAccessToken   string `json:"personalAccessToken,omitempty"`
	DnsPropagationTimeout int    `json:"dnsPropagationTimeout,omitempty"`
	DnsTTL                int    `json:"dnsTTL,omitempty"`
}

func NewChallenger(config *ChallengerConfig) (core.ACMEChallenger, error) {
	if config == nil {
		return nil, fmt.Errorf("the configuration of the acme challenge provider is nil")
	}

	switch config.AuthMethod {
	case "", AUTH_METHOD_APIKEY:
		{
			providerConfig := godaddy.NewDefaultConfig()
			providerConfig.APIKey = config.ApiKey
			providerConfig.APISecret = config.ApiSecret
			if config.DnsPropagationTimeout != 0 {
				providerConfig.PropagationTimeout = time.Duration(config.DnsPropagationTimeout) * time.Second
			}
			if config.DnsTTL != 0 {
				providerConfig.TTL = config.DnsTTL
			}

			provider, err := godaddy.NewDNSProviderConfig(providerConfig)
			if err != nil {
				return nil, err
			}

			return provider, nil
		}

	case AUTH_METHOD_PAT:
		{
			providerConfig := internal.NewDefaultConfig()
			providerConfig.PersonalAccessToken = config.PersonalAccessToken
			if config.DnsPropagationTimeout != 0 {
				providerConfig.PropagationTimeout = time.Duration(config.DnsPropagationTimeout) * time.Second
			}
			if config.DnsTTL != 0 {
				providerConfig.TTL = config.DnsTTL
			}

			provider, err := internal.NewDNSProviderConfig(providerConfig)
			if err != nil {
				return nil, err
			}

			return provider, nil
		}

	default:
		return nil, fmt.Errorf("unsupported auth method '%s'", config.AuthMethod)
	}
}
