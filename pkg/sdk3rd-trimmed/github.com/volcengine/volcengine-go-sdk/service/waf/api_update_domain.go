package waf

import (
	"github.com/volcengine/volcengine-go-sdk/service/waf"
	"github.com/volcengine/volcengine-go-sdk/volcengine"
	"github.com/volcengine/volcengine-go-sdk/volcengine/request"
)

const opUpdateDomain = "UpdateDomain"

func (c *WAF) UpdateDomainRequest(input *UpdateDomainInput) (req *request.Request, output *UpdateDomainOutput) {
	op := &request.Operation{
		Name:       opUpdateDomain,
		HTTPMethod: "POST",
		HTTPPath:   "/",
	}

	if input == nil {
		input = &UpdateDomainInput{}
	}

	output = &UpdateDomainOutput{}
	req = c.newRequest(op, input, output)

	req.HTTPRequest.Header.Set("Content-Type", "application/json; charset=utf-8")

	return
}

func (c *WAF) UpdateDomainWithContext(ctx volcengine.Context, input *UpdateDomainInput, opts ...request.Option) (*UpdateDomainOutput, error) {
	req, out := c.UpdateDomainRequest(input)
	req.SetContext(ctx)
	req.ApplyOptions(opts...)
	return out, req.Send()
}

// UpdateDomainRawWithContext 发送原始 JSON 参数，以保留 SDK 模型尚未定义的字段。
func (c *WAF) UpdateDomainRawWithContext(ctx volcengine.Context, input map[string]interface{}, opts ...request.Option) (*UpdateDomainOutput, error) {
	op := &request.Operation{
		Name:       opUpdateDomain,
		HTTPMethod: "POST",
		HTTPPath:   "/",
	}

	output := &UpdateDomainOutput{}
	req := c.newRequest(op, input, output)
	req.HTTPRequest.Header.Set("Content-Type", "application/json; charset=utf-8")
	req.SetContext(ctx)
	req.ApplyOptions(opts...)
	return output, req.Send()
}

type UpdateDomainInput = waf.UpdateDomainInput

type UpdateDomainOutput = waf.UpdateDomainOutput

type ProtocolPortsForUpdateDomainInput = waf.ProtocolPortsForUpdateDomainInput

type BackendForUpdateDomainInput = waf.BackendForUpdateDomainInput

type BackendGroupForUpdateDomainInput = waf.BackendGroupForUpdateDomainInput

type CloudAccessConfigForUpdateDomainInput = waf.CloudAccessConfigForUpdateDomainInput
