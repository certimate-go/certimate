package workflowtemplate

import (
	"context"
	"fmt"
	"net"
	"net/mail"
	"strings"

	"github.com/certimate-go/certimate/internal/certacme/certifiers"
	"github.com/certimate-go/certimate/internal/certmgmt/deployers"
	"github.com/certimate-go/certimate/internal/certmgmt/purgers"
	"github.com/certimate-go/certimate/internal/domain"
	"github.com/certimate-go/certimate/internal/notify/notifiers"
	"github.com/certimate-go/certimate/internal/pluginhost"
	"github.com/certimate-go/certimate/internal/providerschema"
)

func (s *WorkflowTemplateService) checkAccess(ctx context.Context, id, provider, reserve string) error {
	if id == "" {
		return fmt.Errorf("access for %s is required", provider)
	}
	access, err := s.accessRepo.GetById(ctx, id)
	if err != nil {
		return fmt.Errorf("access %s is unavailable", id)
	}
	if access.Reserve != reserve || access.Provider != provider {
		return fmt.Errorf("access %s does not match %s", id, provider)
	}
	return nil
}

func resolveProvider(n *domain.WorkflowNode, provider string) (string, error) {
	var err error
	switch n.Type {
	case domain.WorkflowNodeTypeBizDeploy:
		_, err = deployers.Registries.Get(domain.DeploymentProviderType(provider))
	case domain.WorkflowNodeTypeBizNotify:
		_, err = notifiers.Registries.Get(domain.NotificationProviderType(provider))
	case domain.WorkflowNodeTypeBizPurge:
		_, err = purgers.Registries.Get(domain.PurgeProviderType(provider))
	case domain.WorkflowNodeTypeBizApply:
		if n.Data.Config["challengeType"] == "http-01" {
			_, err = certifiers.ACMEHttp01Registries.Get(domain.ACMEHttp01ProviderType(provider))
		} else {
			var canonical domain.ACMEDns01ProviderType
			canonical, _, err = certifiers.ACMEDns01Registries.Lookup(domain.ACMEDns01ProviderType(provider))
			provider = string(canonical)
		}
	}
	if err != nil {
		return "", err
	}
	for _, p := range pluginhost.GlobalCatalog().Entries() {
		if p.ProviderType == provider {
			return p.AccessProviderType, nil
		}
	}
	key, _, _ := strings.Cut(provider, "-")
	return key, nil
}

func validateEmail(address string) error {
	if address != "" {
		if parsed, err := mail.ParseAddress(address); err != nil || parsed.Address != address {
			return fmt.Errorf("invalid email address")
		}
	}
	return nil
}

func (s *WorkflowTemplateService) validateNode(ctx context.Context, n *domain.WorkflowNode, pending boundFields, env *providerschema.Envelope, nodes map[string]*domain.WorkflowNode) error {
	c := n.Data.Config
	str := func(key string) string { v, _ := c[key].(string); return strings.TrimSpace(v) }
	require := func(keys ...string) error {
		for _, key := range keys {
			if !pending[key] && str(key) == "" {
				return fmt.Errorf("%s is required", key)
			}
		}
		return nil
	}
	switch n.Type {
	case domain.WorkflowNodeTypeBizApply:
		if err := require("identifier", "contactEmail", "challengeType", "keySource", "keyAlgorithm"); err != nil {
			return err
		}
		if err := validateEmail(str("contactEmail")); err != nil {
			return err
		}
		switch str("identifier") {
		case "domain":
			if err := require("domains"); err != nil {
				return err
			}
			if !pending["domains"] {
				domains := strings.Split(str("domains"), ";")
				for i, d := range domains {
					domains[i] = strings.TrimSpace(d)
					if !isValidDomainName(domains[i], str("challengeType") != "http-01") {
						return fmt.Errorf("invalid domain %q", d)
					}
				}
				c["domains"] = strings.Join(domains, ";")
			}
		case "ip":
			if !pending["ipaddrs"] {
				for _, ip := range strings.Split(str("ipaddrs"), ";") {
					if net.ParseIP(strings.TrimSpace(ip)) == nil {
						return fmt.Errorf("invalid IP address")
					}
				}
			}
		default:
			return fmt.Errorf("invalid identifier")
		}
		if str("keySource") == "custom" {
			if err := require("keyContent"); err != nil {
				return err
			}
		}
		ca := str("caProvider")
		if !pending["caProvider"] && !pending["caProviderAccessId"] && ca != "" && ca != "letsencrypt" && ca != "letsencryptstaging" && (ca != "zerossl" || str("caProviderAccessId") != "") {
			if err := s.checkAccess(ctx, str("caProviderAccessId"), ca, "ca"); err != nil {
				return err
			}
		}
		switch str("challengeType") {
		case domain.ACMEChallengeDNSPersist01:
			if pending["provider"] || pending["providerAccessId"] || str("identifier") != "domain" {
				return fmt.Errorf("invalid DNS-PERSIST-01 fields")
			}
			return require("dnsPersistAccountId")
		case "dns-01", "http-01":
		default:
			return fmt.Errorf("invalid challenge type")
		}
	case domain.WorkflowNodeTypeBizDeploy:
		source := nodes[str("certificateOutputNodeId")]
		if source == nil || (source.Type != domain.WorkflowNodeTypeBizApply && source.Type != domain.WorkflowNodeTypeBizUpload) {
			return fmt.Errorf("invalid certificate source")
		}
	case domain.WorkflowNodeTypeBizNotify:
		if err := require("subject", "message"); err != nil {
			return err
		}
	case domain.WorkflowNodeTypeBizMonitor:
		if err := require("host"); err != nil {
			return err
		}
		if !pending["port"] && !runValidator("port", nil, c["port"]) {
			return fmt.Errorf("invalid port")
		}
	case domain.WorkflowNodeTypeBizUpload:
		return require("certificate", "privateKey")
	case domain.WorkflowNodeTypeDelay:
		if !pending["wait"] && !runValidator("positiveInteger", nil, c["wait"]) {
			return fmt.Errorf("invalid delay")
		}
	case domain.WorkflowNodeTypeStart:
		if str("trigger") == "scheduled" {
			return require("triggerCron")
		}
	}
	if categories[n.Type] == "" || pending["provider"] {
		return nil
	}
	if err := require("provider"); err != nil {
		return err
	}
	provider := str("provider")
	access, err := resolveProvider(n, provider)
	if err != nil {
		return err
	}
	if access != "local" && !pending["providerAccessId"] {
		reserve := ""
		if n.Type == domain.WorkflowNodeTypeBizNotify {
			reserve = "notif"
		}
		if err := s.checkAccess(ctx, str("providerAccessId"), access, reserve); err != nil {
			return err
		}
	}
	if env == nil {
		return fmt.Errorf("configuration schema for %s/%s is unavailable", categories[n.Type], provider)
	}
	return validateProviderConfig(env, options(c), pending)
}
