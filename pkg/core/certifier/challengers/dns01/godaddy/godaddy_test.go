package godaddy

import "testing"

func TestNewChallenger(t *testing.T) {
	testCases := []struct {
		name    string
		config  *ChallengerConfig
		wantErr bool
	}{
		{"nil config", nil, true},
		// Accesses saved before the auth method existed have no `authMethod`.
		{"api key without auth method", &ChallengerConfig{ApiKey: "key", ApiSecret: "secret"}, false},
		{"api key", &ChallengerConfig{AuthMethod: AUTH_METHOD_APIKEY, ApiKey: "key", ApiSecret: "secret"}, false},
		{"api key without secret", &ChallengerConfig{AuthMethod: AUTH_METHOD_APIKEY, ApiKey: "key"}, true},
		{"token", &ChallengerConfig{AuthMethod: AUTH_METHOD_PAT, PersonalAccessToken: "token"}, false},
		{"token missing", &ChallengerConfig{AuthMethod: AUTH_METHOD_PAT, ApiKey: "key", ApiSecret: "secret"}, true},
		{"token with too small ttl", &ChallengerConfig{AuthMethod: AUTH_METHOD_PAT, PersonalAccessToken: "token", DnsTTL: 60}, true},
		{"unknown auth method", &ChallengerConfig{AuthMethod: "unknown", ApiKey: "key", ApiSecret: "secret"}, true},
	}

	for _, tc := range testCases {
		t.Run(tc.name, func(t *testing.T) {
			provider, err := NewChallenger(tc.config)
			if (err != nil) != tc.wantErr {
				t.Fatalf("NewChallenger() error = %v, wantErr = %v", err, tc.wantErr)
			}
			if !tc.wantErr && provider == nil {
				t.Fatal("NewChallenger() returned no provider")
			}
		})
	}
}
