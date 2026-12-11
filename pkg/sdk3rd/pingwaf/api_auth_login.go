package pingwaf

import (
	"fmt"
	"net/http"
)

type LoginRequest struct {
	Email    string `json:"email"`
	Password string `json:"password"`
}

type LoginResponse struct {
	AccessToken  string `json:"access_token"`
	ExpiresIn    int64  `json:"expires_in"`
	RefreshToken string `json:"refresh_token"`
	TokenType    string `json:"token_type"`
	User         *struct {
		AuthSource         string `json:"auth_source"`
		BreadGlass         bool   `json:"bread_glass"`
		CreatedAt          string `json:"created_at"`
		Disabled           bool   `json:"disabled"`
		Email              string `json:"email"`
		ID                 string `json:"id"`
		MustChangePassword bool   `json:"must_change_password"`
		Name               string `json:"name"`
		Role               string `json:"role"`
		UpdatedAt          string `json:"updated_at"`
	} `json:"user"`
}

func (c *Client) Login(req *LoginRequest) (*LoginResponse, error) {
	httpreq, err := c.newRequest(http.MethodPost, "/api/v1/auth/login")
	if err != nil {
		return nil, err
	}

	httpreq.SetBody(req)

	result := &LoginResponse{}
	if _, err := c.doRequestWithResult(httpreq, result); err != nil {
		return result, err
	}

	if result.AccessToken == "" {
		return result, fmt.Errorf("sdkerr: failed to login: access token is empty")
	}

	c.authToken = result.AccessToken

	return result, nil
}
