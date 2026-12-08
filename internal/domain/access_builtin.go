package domain

import "slices"

var builtinAccessProviderTypes = map[AccessProviderType]bool{
	AccessProviderTypeACMECA: true,

	AccessProviderTypeActalisSSL: true,

	AccessProviderTypeAliyun: true,

	AccessProviderTypeAWS:   true,
	AccessProviderTypeAzure: true,

	AccessProviderTypeCloudflare: true,

	AccessProviderTypeCUCCCloud: true,

	AccessProviderTypeDigiCert: true,

	AccessProviderTypeEmail:  true,
	AccessProviderTypeFastly: true,
	AccessProviderTypeFTP:    true,

	AccessProviderTypeGlobalSignAtlas: true,

	AccessProviderTypeGoogleTrustServices: true,

	AccessProviderTypeLetsEncrypt:        true,
	AccessProviderTypeLetsEncryptStaging: true,
	AccessProviderTypeLiteSSL:            true,
	AccessProviderTypeLocal:              true,

	AccessProviderTypeS3:      true,
	AccessProviderTypeSectigo: true,

	AccessProviderTypeSSH:    true,
	AccessProviderTypeSSLCOM: true,

	AccessProviderTypeTencentCloud: true,

	AccessProviderTypeWebhook: true,

	AccessProviderTypeZeroSSL: true,
}

func IsBuiltInAccessProviderType(t AccessProviderType) bool {
	return builtinAccessProviderTypes[t]
}

func AllBuiltInAccessProviderTypes() []AccessProviderType {
	providerTypes := make([]AccessProviderType, 0, len(builtinAccessProviderTypes))
	for providerType := range builtinAccessProviderTypes {
		providerTypes = append(providerTypes, providerType)
	}
	slices.Sort(providerTypes)
	return providerTypes
}
