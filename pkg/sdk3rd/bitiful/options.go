package bitiful

type Options struct {
	Endpoint string
	ApiToken string
}

type OptionsFunc func(*Options)

func WithEndpoint(endpoint string) OptionsFunc {
	return func(o *Options) {
		o.Endpoint = endpoint
	}
}

func WithApiToken(apiToken string) OptionsFunc {
	return func(o *Options) {
		o.ApiToken = apiToken
	}
}
