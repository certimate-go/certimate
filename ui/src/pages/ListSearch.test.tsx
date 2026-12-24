import { type ReactElement } from "react";
import type * as ReactI18Next from "react-i18next";
import { RouterProvider, createMemoryRouter } from "react-router-dom";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { App } from "antd";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import * as accounts from "@/api/collections/acmeaccount";
import * as certificates from "@/api/collections/certificate";
import * as workflows from "@/api/collections/workflow";
import * as runs from "@/api/collections/workflowRun";
import AccessList from "./accesses/AccessList";
import ACMEAccounts from "./acme/ACMEAccounts";
import CertificateList from "./certificates/CertificateList";
import WorkflowDetailRuns from "./workflows/WorkflowDetailRuns";
import WorkflowList from "./workflows/WorkflowList";

vi.mock("react-i18next", async (importOriginal) => {
  const t = (key: string, params?: { filter: string }) => params?.filter ?? key;
  return { ...(await importOriginal<typeof ReactI18Next>()), getI18n: () => ({ t }), useTranslation: () => ({ t, i18n: { language: "en" } }) };
});
vi.mock("@/stores/settings", () => ({
  usePersistenceSettingsStore: () => ({ settings: {}, loadSettings: vi.fn() }),
  useSSLProviderSettingsStore: () => ({ settings: {}, loadSettings: vi.fn() }),
}));
vi.mock("@/api/collections/access", () => ({
  list: async () => ({
    items: [
      { id: "one", name: "test DNS", provider: "cloudflare" },
      { id: "two", name: "test notification", provider: "webhook", reserve: "notif" },
      { id: "three", name: "test CA", provider: "zerossl", reserve: "ca" },
      { id: "four", name: "SSH host", provider: "ssh" },
    ],
  }),
}));

beforeEach(() => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe = vi.fn();
      unobserve = vi.fn();
      disconnect = vi.fn();
    }
  );
  vi.stubGlobal("matchMedia", (media: string) => ({ media, matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const empty = { page: 1, perPage: 10, totalPages: 0, items: [], totalItems: 0 };
const renderList = (element: ReactElement, url: string) => {
  const router = createMemoryRouter(
    [
      { path: "/", element: <App>{element}</App> },
      { path: "/accesses/new", element: null },
    ],
    { initialEntries: [url] }
  );
  const { container } = render(<RouterProvider router={router} />);
  const input = screen.getByRole("combobox", { name: /search.input.placeholder/ });
  const params = () => Object.fromEntries(new URLSearchParams(router.state.location.search));
  const search = (text: string) => {
    fireEvent.change(input, { target: { value: text } });
    fireEvent.click(screen.getByRole("button", { name: "search" }));
  };
  const reset = () => fireEvent.click(screen.getByRole("button", { name: "common.components.filtersearch.reset" }));
  return { input, params, router, search, reset, listView: within(container) };
};

it("combines workflow state and keyword, resets paging and restores the original search on Back", async () => {
  const list = vi.spyOn(workflows, "list").mockResolvedValue(empty);
  const { input, params, router, search } = renderList(<WorkflowList />, "/?state=enabled&keyword=old&page=3&perPage=20");
  expect(list).toHaveBeenCalledWith(expect.objectContaining({ enabled: true, keyword: "old", page: 3, perPage: 20 }));
  search("state:disabled site");
  await waitFor(() => expect(list).toHaveBeenLastCalledWith(expect.objectContaining({ enabled: false, keyword: "site", page: 1 })));
  expect(params()).toEqual({ state: "disabled", keyword: "site", page: "1", perPage: "20" });
  await act(() => router.navigate(-1));
  expect(input).toHaveValue("old");
  expect(list).toHaveBeenLastCalledWith(expect.objectContaining({ enabled: true, page: 3 }));
});

it("keeps a certificate workflow scope until its tag is removed and resets all remaining filters", async () => {
  const list = vi.spyOn(certificates, "list").mockResolvedValue(empty);
  const { search, reset, params } = renderList(<CertificateList />, "/?workflow=w1&state=invalid");
  expect(list).toHaveBeenCalledWith(expect.objectContaining({ workflowId: "w1", state: "" }));
  search("example.org state:expiringWithoutReplacement");
  await waitFor(() => expect(list).toHaveBeenLastCalledWith(expect.objectContaining({ workflowId: "w1", state: "expiringWithoutReplacement" })));
  fireEvent.click(screen.getByRole("button", { name: "workflow.page.heading" }));
  await waitFor(() => expect(params()).toEqual({ keyword: "example.org", state: "expiringWithoutReplacement", page: "1", perPage: "15" }));
  reset();
  await waitFor(() => expect(params()).toEqual({ page: "1", perPage: "15" }));
});

it("submits an ACME account URI alongside a CA filter without dropping the sorter", async () => {
  const list = vi.spyOn(accounts, "list").mockResolvedValue(empty);
  const { search } = renderList(<ACMEAccounts />, "/?sortBy=%2Bupdated");
  search("ca:letsencrypt https://example.org/acct/42");
  await waitFor(() =>
    expect(list).toHaveBeenLastCalledWith(expect.objectContaining({ keyword: "https://example.org/acct/42", ca: "letsencrypt", sort: "+updated" }))
  );
});

it.each(["dns", "hosting"])("groups %s links under the combined provider usage for listing and creation", async (usage) => {
  const { router } = renderList(<AccessList />, `/?usage=${usage}`);
  await screen.findByText("test DNS");
  expect(screen.getByText("SSH host")).toBeInTheDocument();
  const options = screen.getAllByRole("radio");
  expect(options).toHaveLength(3);
  expect(options[0]).toHaveAccessibleName("access.props.usage.dns_hosting");
  expect(options[0]).toBeChecked();
  expect(options[1]).toHaveAccessibleName("access.props.usage.ca");
  expect(options[2]).toHaveAccessibleName("access.props.usage.notification");
  fireEvent.click(screen.getByText("access.actions.create.button"));
  expect(router.state.location).toMatchObject({ pathname: "/accesses/new", search: "?usage=dns-hosting" });
});

it("keeps the selected credential usage when searching, resetting and creating", async () => {
  const { input, search, params, router } = renderList(<AccessList />, "/?page=2&perPage=10");
  fireEvent.click(screen.getByRole("radio", { name: "access.props.usage.notification" }));
  await screen.findByText("test notification");
  expect(params()).toMatchObject({ usage: "notification", page: "1", perPage: "10" });
  expect(screen.queryByText("test DNS")).not.toBeInTheDocument();

  search("usage:dns");
  await screen.findByText("access.text.no_matches");
  expect(params()).toMatchObject({ usage: "notification", keyword: "usage:dns" });
  fireEvent.click(screen.getByText("common.button.reset_filters"));
  await screen.findByText("test notification");
  expect(input).toHaveValue("");
  expect(params()).toEqual({ usage: "notification", page: "1", perPage: "10" });
  fireEvent.click(screen.getByText("access.actions.create.button"));
  expect(router.state.location).toMatchObject({ pathname: "/accesses/new", search: "?usage=notification" });
});

it("uses the selected CA for creation from an empty result and restores the usage on Back", async () => {
  const { router } = renderList(<AccessList />, "/?usage=ca&keyword=missing");
  await screen.findByText("access.text.no_matches");
  fireEvent.click(screen.getAllByText("access.actions.create.button")[1]);
  expect(router.state.location).toMatchObject({ pathname: "/accesses/new", search: "?usage=ca" });
  await act(() => router.navigate(-1));
  expect(screen.getByRole("radio", { name: "access.props.usage.ca" })).toBeChecked();
  fireEvent.click(await screen.findByText("common.button.reset_filters"));
  await screen.findByText("test CA");
  expect(screen.queryByText("test notification")).not.toBeInTheDocument();
});

it("defaults to providers and only suggests credentials in the current usage", async () => {
  const { input, params, router } = renderList(<AccessList />, "/?usage=unknown");
  await screen.findByText("test DNS");
  expect(screen.getByRole("radio", { name: "access.props.usage.dns_hosting" })).toBeChecked();
  fireEvent.change(input, { target: { value: "test" } });
  await screen.findByRole("option", { name: "one" });
  expect(screen.queryByText("two")).not.toBeInTheDocument();
  expect(screen.queryByText("three")).not.toBeInTheDocument();
  fireEvent.keyDown(input, { key: "ArrowDown", keyCode: 40, which: 40 });
  fireEvent.keyDown(input, { key: "Enter", keyCode: 13, which: 13 });
  await waitFor(() => expect(params()).toMatchObject({ usage: "dns-hosting", keyword: "one" }));

  fireEvent.change(input, { target: { value: "unsubmitted" } });
  await act(() => router.navigate(-1));
  expect(input).toHaveValue("");
});

it("preserves the run date range while searching by status, then clears both", async () => {
  const list = vi.spyOn(runs, "list").mockResolvedValue(empty);
  const { search, reset, params } = renderList(<WorkflowDetailRuns />, "/?since=2026-01-01&until=2026-01-15");
  search("status:failed");
  await waitFor(() => expect(list).toHaveBeenLastCalledWith(expect.objectContaining({ status: "failed", timerange: [expect.any(Date), expect.any(Date)] })));
  expect(params()).toMatchObject({ since: "2026-01-01", until: "2026-01-15" });
  reset();
  await waitFor(() => expect(list).toHaveBeenLastCalledWith(expect.objectContaining({ status: undefined, timerange: [undefined, undefined] })));
});

it("uses draft filters for account suggestions, hides stale rows on failure and retries the selected ID", async () => {
  const account = { id: "account1", ca: "zerossl", email: "ops@example.org", acmeDirUrl: "", acmeAcctUrl: "", created: "", updated: "" };
  const list = vi.spyOn(accounts, "list").mockResolvedValue({ ...empty, totalItems: 1, items: [account] });
  const { input, params, listView } = renderList(<ACMEAccounts />, "/?page=2");
  await listView.findByText(account.email);
  fireEvent.change(input, { target: { value: "ca:zerossl ops" } });
  const suggestion = await screen.findByText(account.id);
  expect(list).toHaveBeenLastCalledWith(expect.objectContaining({ ca: "zerossl", keyword: "ops" }));
  expect(params()).toEqual({ page: "2" });

  vi.spyOn(console, "error").mockImplementation(() => {});
  list.mockRejectedValueOnce(new Error("unavailable"));
  fireEvent.click(suggestion);
  await screen.findByText("common.text.nodata_failed");
  expect(listView.queryByText(account.email)).not.toBeInTheDocument();
  expect(params()).toMatchObject({ ca: "zerossl", keyword: account.id, page: "1" });
  fireEvent.click(screen.getByText("common.button.reload"));
  await listView.findByText(account.email);
  expect(list).toHaveBeenLastCalledWith(expect.objectContaining({ ca: "zerossl", keyword: account.id, page: 1 }));
});
