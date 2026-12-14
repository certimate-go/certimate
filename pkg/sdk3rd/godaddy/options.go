package godaddy

type Options struct {
	PersonalAccessToken string
}

type OptionsFunc func(*Options)

func WithPersonalAccessToken(personalAccessToken string) OptionsFunc {
	return func(o *Options) {
		o.PersonalAccessToken = personalAccessToken
	}
}
