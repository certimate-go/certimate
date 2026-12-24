import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Form, Input } from "antd";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { TemplateFieldContext } from "./_context";
import TemplateFormItem from "./TemplateFormItem";

vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

beforeAll(() => {
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
});
afterEach(cleanup);
afterAll(() => {
  vi.unstubAllGlobals();
});

const open = vi.fn();
const register = vi.fn(() => vi.fn());
const param = { id: "site", title: "CDN hostname", required: true, bindings: [{ nodeId: "cdn", field: "providerConfig.domain" }] };
const field = (
  <Form preserve={false}>
    <TemplateFormItem name={["providerConfig", "domain"]} label="Domain">
      <Input />
    </TemplateFormItem>
    <TemplateFormItem name="timeout" label="Hidden field" hidden>
      <Input />
    </TemplateFormItem>
    <Form.Item name="source" label="Structural field">
      <Input />
    </Form.Item>
  </Form>
);
const editor = (binding?: string) => (
  <TemplateFieldContext.Provider value={{ register, open, bindings: binding ? [{ param, field: binding }] : [] }}>{field}</TemplateFieldContext.Provider>
);

describe("inline template fields", () => {
  it("does not change a regular workflow form", () => {
    render(field);
    expect(screen.getByLabelText("Domain")).toBeVisible();
    expect(screen.queryByRole("button")).toBeNull();
  });
  it("only exposes declared, visible fields using their original labels and names", () => {
    render(editor());
    fireEvent.click(screen.getByRole("button"));
    expect(open).toHaveBeenCalledWith({ field: "providerConfig.domain", title: "Domain" });
  });
  it("renders a reference in place of the control, preserving the fixed value until the node is saved", () => {
    const { rerender } = render(editor());
    const input = screen.getByLabelText("Domain");
    fireEvent.change(input, { target: { value: "www.example.org" } });
    rerender(editor("providerConfig.domain"));
    expect(screen.getByText("CDN hostname")).toBeVisible();
    expect(input.closest(".ant-form-item")).toHaveClass("ant-form-item-hidden");
    rerender(editor());
    expect(screen.getByLabelText("Domain")).toHaveValue("www.example.org");
  });
  it("hides credentials and nested options covered by a provider parameter", () => {
    render(
      <TemplateFieldContext.Provider value={{ register, open, bindings: [{ field: "provider", param }] }}>
        <Form>
          <TemplateFormItem parameterField="providerAccessId" label="Access">
            <Form.Item name="providerAccessId" noStyle>
              <Input />
            </Form.Item>
          </TemplateFormItem>
          <TemplateFormItem name={["providerConfig", "domain"]} label="Domain">
            <Input />
          </TemplateFormItem>
        </Form>
      </TemplateFieldContext.Provider>
    );
    expect(screen.queryByRole("button")).toBeNull();
  });
});
