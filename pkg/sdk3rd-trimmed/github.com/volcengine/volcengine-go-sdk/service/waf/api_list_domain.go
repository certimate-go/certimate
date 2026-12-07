package waf

import (
	"github.com/volcengine/volcengine-go-sdk/service/waf"
	"github.com/volcengine/volcengine-go-sdk/volcengine"
	"github.com/volcengine/volcengine-go-sdk/volcengine/request"
)

const opListDomain = "ListDomain"

func (c *WAF) ListDomainRequest(input *ListDomainInput) (req *request.Request, output *ListDomainOutput) {
	op := &request.Operation{
		Name:       opListDomain,
		HTTPMethod: "POST",
		HTTPPath:   "/",
	}

	if input == nil {
		input = &ListDomainInput{}
	}

	output = &ListDomainOutput{}
	req = c.newRequest(op, input, output)

	req.HTTPRequest.Header.Set("Content-Type", "application/json; charset=utf-8")

	return
}

func (c *WAF) ListDomainWithContext(ctx volcengine.Context, input *ListDomainInput, opts ...request.Option) (*ListDomainOutput, error) {
	req, out := c.ListDomainRequest(input)
	req.SetContext(ctx)
	req.ApplyOptions(opts...)
	return out, req.Send()
}

// ListDomainRawWithContext 使用自定义输出结构接收响应，避免 SDK 模型缺失新增返回字段。
func (c *WAF) ListDomainRawWithContext(ctx volcengine.Context, input *ListDomainInput, output interface{}, opts ...request.Option) error {
	op := &request.Operation{
		Name:       opListDomain,
		HTTPMethod: "POST",
		HTTPPath:   "/",
	}

	if input == nil {
		input = &ListDomainInput{}
	}

	req := c.newRequest(op, input, output)
	req.HTTPRequest.Header.Set("Content-Type", "application/json; charset=utf-8")
	req.SetContext(ctx)
	req.ApplyOptions(opts...)
	return req.Send()
}

type ListDomainInput = waf.ListDomainInput

type ListDomainOutput = waf.ListDomainOutput

type BackendForListDomainOutput = waf.BackendForListDomainOutput

type BackendGroupForListDomainOutput = waf.BackendGroupForListDomainOutput

type CloudAccessConfigForListDomainOutput = waf.CloudAccessConfigForListDomainOutput
