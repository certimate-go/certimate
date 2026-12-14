package cloudns

import (
	"fmt"
	"time"

	"github.com/go-acme/lego/v5/providers/dns/cloudns"
	"github.com/samber/lo"

	"github.com/certimate-go/certimate/pkg/core"
)

type ChallengerConfig struct {
	AuthId                string `json:"authId"`
	AuthPassword          string `json:"authPassword"`
	IsSubAuth             bool   `json:"isSubAuth,omitempty"`
	DnsPropagationTimeout int    `json:"dnsPropagationTimeout,omitempty"`
	DnsTTL                int    `json:"dnsTTL,omitempty"`
}

func NewChallenger(config *ChallengerConfig) (core.ACMEChallenger, error) {
	if config == nil {
		return nil, fmt.Errorf("the configuration of the acme challenge provider is nil")
	}

	providerConfig := cloudns.NewDefaultConfig()
	providerConfig.AuthID = lo.If(!config.IsSubAuth, config.AuthId).Else("")
	providerConfig.AuthPassword = config.AuthPassword
	providerConfig.SubAuthID = lo.If(config.IsSubAuth, config.AuthId).Else("")
	if config.DnsPropagationTimeout != 0 {
		providerConfig.PropagationTimeout = time.Duration(config.DnsPropagationTimeout) * time.Second
	}
	if config.DnsTTL != 0 {
		providerConfig.TTL = config.DnsTTL
	}

	provider, err := cloudns.NewDNSProviderConfig(providerConfig)
	if err != nil {
		return nil, err
	}

	return provider, nil
}
