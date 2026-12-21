import { RouterProvider, createMemoryRouter } from "react-router-dom";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { App } from "antd";
import { ClientResponseError } from "pocketbase";
import { afterAll, afterEach, beforeAll, expect, it, vi } from "vitest";

import * as MarketAPI from "@/api/pluginmarket";
import PluginList from "./PluginList";

vi.mock("@/api/pluginmarket", async (importOriginal) => ({
  ...(await importOriginal<typeof MarketAPI>()),
  fetchMarketListing: vi.fn(),
  fetchOfficialMirror: vi.fn(),
  installPlugin: vi.fn(),
  updatePlugin: vi.fn(),
  getInstallStatus: vi.fn(),
}));
vi.mock("@/stores/pluginCatalog", () => ({ usePluginCatalogStore: () => vi.fn() }));
vi.mock("react-i18next", () => ({
  useTranslation: () => translations,
}));

const translations = { t: (key: string, fallback?: string) => (typeof fallback === "string" ? fallback : key), i18n: { language: "en" } };
const official = { id: "official", repository: "certimate-go/plugins" };
const custom = { id: "custom", repository: "fixture/plugins" };
const base: MarketAPI.MarketEntry = {
  provider_type: "sample",
  display_name_key: "",
  category: "",
  version: "1.0.0",
  description: "",
  status: "not_installed",
  source: official,
  official: true,
  sourceAvailable: true,
  listed: true,
  canInstall: true,
  canUpdate: false,
  canDelete: false,
};
const listing: MarketAPI.MarketPage = {
  items: [base, { ...base, source: custom, official: false }],
  page: 1,
  totalItems: 2,
  refreshing: false,
  activeJobs: [],
  sources: [
    { ...official, official: true, stale: false, refreshing: false },
    { ...custom, official: false, stale: false, refreshing: false },
  ],
};

const renderPluginList = (initialEntry = "/plugins") => {
  const router = createMemoryRouter(
    [
      {
        path: "/plugins",
        element: (
          <App>
            <PluginList />
          </App>
        ),
      },
    ],
    { initialEntries: [initialEntry] }
  );
  return { ...render(<RouterProvider router={router} />), router };
};

beforeAll(() => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe = vi.fn();
      unobserve = vi.fn();
      disconnect = vi.fn();
    }
  );
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: false,
    media: query,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});
afterAll(() => vi.unstubAllGlobals());

it("refreshes the listing from the toolbar", async () => {
  vi.mocked(MarketAPI.fetchMarketListing).mockResolvedValue(listing);
  renderPluginList();
  await screen.findByText(custom.repository);

  fireEvent.click(screen.getByRole("button", { name: "plugin.market.action.refresh" }));
  await waitFor(() => expect(MarketAPI.fetchMarketListing).toHaveBeenLastCalledWith(expect.objectContaining({ refresh: true })));
});

it("restores pagination from the URL and resets the page on search", async () => {
  vi.mocked(MarketAPI.fetchMarketListing).mockImplementation(async ({ page }) => ({ ...listing, page, totalItems: 120 }));
  const { router } = renderPluginList("/plugins?status=not_installed&page=2&perPage=15");
  await screen.findByText(custom.repository);
  expect(MarketAPI.fetchMarketListing).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2, perPage: 15 }));

  const pageThree = () => within(screen.getByTitle("3")).getByRole("button");
  fireEvent.click(pageThree());
  await waitFor(() => expect(router.state.location.search).toBe("?status=not_installed&page=3&perPage=15"));
  await waitFor(() => expect(pageThree()).toHaveAttribute("aria-current", "page"));

  fireEvent.change(searchInput(), { target: { value: "sample" } });
  fireEvent.click(screen.getByRole("button", { name: "search" }));
  await waitFor(() => expect(MarketAPI.fetchMarketListing).toHaveBeenLastCalledWith(expect.objectContaining({ page: 1, perPage: 15, keyword: "sample" })));
  expect(router.state.location.search).toBe("?status=not_installed&perPage=15&keyword=sample");

  await act(() => router.navigate(-1));
  await waitFor(() => expect(MarketAPI.fetchMarketListing).toHaveBeenLastCalledWith(expect.objectContaining({ page: 3, perPage: 15, keyword: "" })));
});

it.each([
  { action: "plugin.market.sources.manage", verify: (dialog: HTMLElement) => within(dialog).findByLabelText("plugin.market.sources.repository") },
  { action: "plugin.market.mirror.title", verify: (dialog: HTMLElement) => within(dialog).findByText("https://cdn.jsdelivr.net") },
])("opens $action from the toolbar menu", async ({ action, verify }) => {
  vi.mocked(MarketAPI.fetchMarketListing).mockResolvedValue(listing);
  vi.mocked(MarketAPI.fetchOfficialMirror).mockResolvedValue({
    mirror: { mode: "default" },
    defaultBase: "https://cdn.jsdelivr.net",
    presets: [],
  });
  renderPluginList();
  await screen.findByText(custom.repository);

  fireEvent.click(screen.getByRole("button", { name: "plugin.market.action.market_actions" }));
  fireEvent.click(await screen.findByRole("menuitem", { name: action }));
  const dialog = await screen.findByRole("dialog");
  expect(within(dialog).getByText(action)).toBeInTheDocument();
  expect(await verify(dialog)).toBeInTheDocument();
});

it("badges the official listing and sends the selected custom source without polling on an ownership conflict", async () => {
  vi.mocked(MarketAPI.fetchMarketListing).mockResolvedValue(listing);
  vi.mocked(MarketAPI.installPlugin).mockRejectedValue(
    new ClientResponseError({ status: 409, response: { message: "Owned by another source", data: { reason: "ownership_conflict" } } })
  );
  const { container } = renderPluginList();
  await screen.findByText(custom.repository);
  const cards = Array.from(container.querySelectorAll<HTMLElement>(".ant-card"));
  expect(cards).toHaveLength(2);
  const customCard = cards.find((card) => card.textContent?.includes(custom.repository));
  expect(customCard).toBeDefined();
  expect(screen.getAllByRole("img", { name: "plugin.market.sources.official" })).toHaveLength(1);
  if (!customCard) throw new Error("missing custom card");
  expect(within(customCard).queryByRole("img", { name: "plugin.market.sources.official" })).toBeNull();
  fireEvent.click(within(customCard).getByRole("button", { name: "plugin.market.action.install" }));
  await waitFor(() => expect(MarketAPI.installPlugin).toHaveBeenCalledWith({ providerType: "sample", source: custom.id }));
  await screen.findByText("Owned by another source");
  expect(MarketAPI.getInstallStatus).not.toHaveBeenCalled();
});

it("labels plugins that provide a credential form before installation", async () => {
  vi.mocked(MarketAPI.fetchMarketListing).mockResolvedValue({
    ...listing,
    items: [
      { ...base, has_access_schema: true },
      { ...base, source: custom, official: false },
    ],
  });
  renderPluginList();

  await screen.findByText(custom.repository);
  expect(await screen.findAllByText("plugin.market.label.has_access_schema")).toHaveLength(1);
});

it("explains when official update content fails verification", async () => {
  vi.mocked(MarketAPI.fetchMarketListing).mockResolvedValue({
    ...listing,
    items: [{ ...base, status: "update_available", canInstall: false, canUpdate: true, installedOrigin: official }],
    totalItems: 1,
  });
  const queued = { id: "update-1", providerType: "sample", source: official, operation: "update", state: "queued" } satisfies MarketAPI.InstallJobStatus;
  vi.mocked(MarketAPI.updatePlugin).mockResolvedValue(queued);
  vi.mocked(MarketAPI.getInstallStatus).mockResolvedValue({ ...queued, state: "failed", errorReason: "official_checksum_mismatch" });
  renderPluginList();

  fireEvent.click(await screen.findByRole("button", { name: "plugin.market.action.more" }));
  fireEvent.click(await screen.findByRole("menuitem", { name: "plugin.market.action.update" }));
  expect(await screen.findByText("plugin.market.error.official_checksum_mismatch", {}, { timeout: 3000 })).toBeInTheDocument();
  expect(MarketAPI.getInstallStatus).toHaveBeenCalledWith("sample");
});

it("renders local removal only on the owning listing", async () => {
  vi.mocked(MarketAPI.fetchMarketListing).mockResolvedValue({
    ...listing,
    items: [
      { ...base, status: "ownership_conflict", canInstall: false, installedOrigin: custom },
      { ...base, source: custom, official: false, status: "installed", canInstall: false, canDelete: true },
    ],
  });
  renderPluginList();
  await screen.findByText(custom.repository);
  expect(screen.getAllByRole("button", { name: "plugin.market.action.more" })).toHaveLength(1);
  expect(screen.queryByRole("button", { name: "plugin.market.action.install" })).toBeNull();
});

const mockSearchListing = () => {
  vi.mocked(MarketAPI.fetchMarketListing).mockImplementation(async (query) => {
    const items = query.providerType
      ? listing.items.filter((entry) => entry.provider_type === query.providerType && entry.source.id === query.source)
      : listing.items;
    return { ...listing, items, totalItems: items.length };
  });
};

const searchInput = () => screen.getByRole("combobox", { name: "plugin.market.action.search_placeholder" });
const pressKey = (key: string, keyCode: number) => {
  fireEvent.keyDown(searchInput(), { key, code: key, keyCode, which: keyCode });
  fireEvent.keyUp(searchInput(), { key, code: key, keyCode, which: keyCode });
};

it("suggests matches without changing the grid and selects a single source, then allows a broad search", async () => {
  mockSearchListing();
  const { container, router } = renderPluginList("/plugins?status=not_installed");
  await screen.findByText(custom.repository);
  fireEvent.focus(searchInput());
  fireEvent.change(searchInput(), { target: { value: "sam" } });
  await screen.findByText("sample · fixture/plugins");
  expect(container.querySelectorAll(".ant-card")).toHaveLength(2);
  expect(router.state.location.search).toBe("?status=not_installed");
  fireEvent.click(screen.getByText("sample · fixture/plugins"));
  await waitFor(() =>
    expect(MarketAPI.fetchMarketListing).toHaveBeenLastCalledWith(
      expect.objectContaining({
        keyword: "",
        providerType: "sample",
        source: custom.id,
        page: 1,
      })
    )
  );
  await waitFor(() => expect(container.querySelectorAll(".ant-card")).toHaveLength(1));
  expect(searchInput()).toHaveValue("sample");
  expect(Object.fromEntries(new URLSearchParams(router.state.location.search))).toEqual({
    status: "not_installed",
    providerType: "sample",
    providerSource: custom.id,
  });
  fireEvent.click(screen.getByRole("button", { name: "search" }));
  await waitFor(() =>
    expect(MarketAPI.fetchMarketListing).toHaveBeenLastCalledWith(
      expect.objectContaining({
        keyword: "sample",
        providerType: undefined,
        source: "",
      })
    )
  );
  await waitFor(() => expect(container.querySelectorAll(".ant-card")).toHaveLength(2));
  expect(Object.fromEntries(new URLSearchParams(router.state.location.search))).toEqual({ status: "not_installed", keyword: "sample" });
});

it("submits a keyword on bare Enter even while suggestions are open", async () => {
  mockSearchListing();
  renderPluginList();
  await screen.findByText(custom.repository);
  fireEvent.focus(searchInput());
  fireEvent.change(searchInput(), { target: { value: "sam" } });
  await screen.findByText("sample · fixture/plugins");
  pressKey("Enter", 13);
  await waitFor(() =>
    expect(MarketAPI.fetchMarketListing).toHaveBeenLastCalledWith(
      expect.objectContaining({
        keyword: "sam",
        providerType: undefined,
        perPage: 30,
      })
    )
  );
});

it("selects the highlighted suggestion on Enter without overwriting it with keyword search", async () => {
  mockSearchListing();
  const { container } = renderPluginList();
  await screen.findByText(custom.repository);
  fireEvent.focus(searchInput());
  fireEvent.change(searchInput(), { target: { value: "sam" } });
  await screen.findByText("sample · fixture/plugins");
  pressKey("ArrowDown", 40);
  pressKey("Enter", 13);
  await waitFor(() =>
    expect(MarketAPI.fetchMarketListing).toHaveBeenLastCalledWith(
      expect.objectContaining({
        keyword: "",
        providerType: "sample",
        source: official.id,
        perPage: 30,
      })
    )
  );
  await waitFor(() => expect(container.querySelectorAll(".ant-card")).toHaveLength(1));
  expect(searchInput()).toHaveValue("sample");
});

it("ignores delayed suggestions after a keyword submit and keeps search usable after suggestion failure", async () => {
  let resolveSuggestion: (value: MarketAPI.MarketPage) => void = () => {};
  vi.mocked(MarketAPI.fetchMarketListing).mockImplementation(async ({ perPage, keyword }) => {
    if (perPage !== 10) return listing;
    if (keyword === "other") throw new Error("unavailable");
    return new Promise((resolve) => {
      resolveSuggestion = resolve;
    });
  });
  const { router } = renderPluginList();
  await screen.findByText(custom.repository);
  fireEvent.focus(searchInput());
  fireEvent.change(searchInput(), { target: { value: "sam" } });
  await waitFor(() => expect(MarketAPI.fetchMarketListing).toHaveBeenCalledWith(expect.objectContaining({ perPage: 10, keyword: "sam" })));
  pressKey("Enter", 13);
  await waitFor(() => expect(router.state.location.search).toBe("?keyword=sam"));
  await act(async () => resolveSuggestion(listing));
  expect(screen.queryByText("sample · fixture/plugins")).toBeNull();

  fireEvent.change(searchInput(), { target: { value: "other" } });
  await waitFor(() => expect(MarketAPI.fetchMarketListing).toHaveBeenCalledWith(expect.objectContaining({ perPage: 10, keyword: "other" })));
  pressKey("Enter", 13);
  await waitFor(() => expect(router.state.location.search).toBe("?keyword=other"));
});

it("lists purge plugins and filters the market by the purge capability", async () => {
  vi.mocked(MarketAPI.fetchMarketListing).mockResolvedValue({
    ...listing,
    items: [{ ...base, capability: "purge", provider_type: "baiducloud-cert-purger" }],
    totalItems: 1,
  });
  renderPluginList();
  await screen.findByText("baiducloud-cert-purger");
  expect(screen.getByText("purge")).toBeInTheDocument();

  fireEvent.focus(searchInput());
  fireEvent.click(await screen.findByText("plugin.market.filter.capability"));
  await screen.findByText("plugin.market.capability.purge");
  fireEvent.click(screen.getByText("plugin.market.capability.purge"));
  await waitFor(() => expect(MarketAPI.fetchMarketListing).toHaveBeenCalledWith(expect.objectContaining({ capability: "purge", providerType: undefined })));
});

it("keeps showing suggestions when whitespace around the keyword changes", async () => {
  mockSearchListing();
  renderPluginList();
  await screen.findByText(custom.repository);
  fireEvent.focus(searchInput());
  for (const value of ["sam", "sam ", " sam ", "sam"]) {
    fireEvent.change(searchInput(), { target: { value } });
    await screen.findByText("sample · fixture/plugins");
  }
});

it("uses the draft filters for suggestions and restores the previous query on back", async () => {
  mockSearchListing();
  const { router } = renderPluginList("/plugins?status=installed&page=2&perPage=15&keyword=old");
  await screen.findByText(custom.repository);
  fireEvent.focus(searchInput());
  fireEvent.change(searchInput(), { target: { value: "status:not_installed type:DNS source:fixture/plugins sam" } });
  await screen.findByText("sample · fixture/plugins");
  const query = { page: 1, keyword: "sam", status: "not_installed", capability: "dns", source: "custom" };
  expect(MarketAPI.fetchMarketListing).toHaveBeenLastCalledWith(expect.objectContaining({ ...query, perPage: 10 }));
  expect(router.state.location.search).toBe("?status=installed&page=2&perPage=15&keyword=old");

  pressKey("Enter", 13);
  await waitFor(() => expect(MarketAPI.fetchMarketListing).toHaveBeenLastCalledWith(expect.objectContaining({ ...query, perPage: 15 })));
  expect(searchInput()).toHaveValue("sam");
  expect(Object.fromEntries(new URLSearchParams(router.state.location.search))).toEqual({
    status: "not_installed",
    capability: "dns",
    source: "custom",
    keyword: "sam",
    perPage: "15",
  });

  await act(() => router.navigate(-1));
  expect(searchInput()).toHaveValue("old");
  expect(screen.getByText("plugin.market.filter.installed")).toBeInTheDocument();
  expect(screen.queryByText("plugin.market.capability.dns")).toBeNull();
});

it("selects a market from its repository and clears all filters without a keyword", async () => {
  mockSearchListing();
  const { router } = renderPluginList("/plugins?capability=dns");
  await screen.findByText(custom.repository);
  fireEvent.focus(searchInput());
  fireEvent.click(await screen.findByText("plugin.market.sources.filter"));
  expect(searchInput()).toHaveValue("source:");
  fireEvent.click(await screen.findByRole("option", { name: custom.repository }));
  await waitFor(() => expect(router.state.location.search).toBe("?capability=dns&source=custom"));
  expect(searchInput()).toHaveValue("");
  fireEvent.click(screen.getByRole("button", { name: "common.components.filtersearch.reset" }));
  await waitFor(() => expect(router.state.location.search).toBe(""));
  expect(MarketAPI.fetchMarketListing).toHaveBeenLastCalledWith(expect.objectContaining({ capability: "all", source: "", keyword: "" }));
});
