import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterAll, afterEach, beforeAll, expect, it, vi } from "vitest";

import { type MarketMirrorSettings, fetchOfficialMirror, saveOfficialMirror } from "@/api/pluginmarket";
import OfficialMarketMirrorModal from "./OfficialMarketMirrorModal";

vi.mock("@/api/pluginmarket", () => ({ fetchOfficialMirror: vi.fn(), saveOfficialMirror: vi.fn() }));
vi.mock("react-i18next", () => ({ useTranslation: () => locale }));

const locale = { t: (key: string) => key };
const defaultSettings = { mirror: { mode: "default" }, defaultBase: "https://cdn.jsdmirror.com", presets: [] } satisfies MarketMirrorSettings;

beforeAll(() => {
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

it("edits an existing custom mirror and saves its trimmed address", async () => {
  vi.mocked(fetchOfficialMirror).mockResolvedValue({ ...defaultSettings, mirror: { mode: "custom", baseUrl: "https://first.example" } });
  vi.mocked(saveOfficialMirror).mockResolvedValue({ ...defaultSettings, mirror: { mode: "custom", baseUrl: "https://second.example/path" } });
  const onSaved = vi.fn();
  render(<OfficialMarketMirrorModal onClose={vi.fn()} onSaved={onSaved} />);
  const field = await screen.findByLabelText("plugin.market.mirror.base");
  expect(field).toHaveProperty("value", "https://first.example");
  fireEvent.change(field, { target: { value: " https://second.example/path " } });
  fireEvent.click(screen.getByRole("button", { name: "plugin.market.mirror.save" }));
  await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
  expect(saveOfficialMirror).toHaveBeenCalledWith({ mode: "custom", baseUrl: "https://second.example/path" });
});

it("keeps the saved preset selected and saves another preset by ID", async () => {
  const presets = [
    { id: "jsdelivr", name: "jsDelivr", baseUrl: "https://cdn.jsdelivr.net" },
    { id: "jsdmirror", name: "JSDMirror", baseUrl: "https://cdn.jsdmirror.com" },
  ];
  vi.mocked(fetchOfficialMirror).mockResolvedValue({ ...defaultSettings, mirror: { mode: "preset", preset: "jsdelivr" }, presets });
  vi.mocked(saveOfficialMirror).mockResolvedValue({ ...defaultSettings, mirror: { mode: "preset", preset: "jsdmirror" }, presets });
  const onSaved = vi.fn();
  render(<OfficialMarketMirrorModal onClose={vi.fn()} onSaved={onSaved} />);
  expect(await screen.findByRole("radio", { name: "jsDelivr" })).toHaveAttribute("aria-checked", "true");
  fireEvent.click(screen.getByRole("radio", { name: "JSDMirror" }));
  expect(screen.getByRole("radio", { name: "JSDMirror" })).toHaveAttribute("aria-checked", "true");
  expect(screen.getAllByText("https://cdn.jsdmirror.com").length).toBeGreaterThan(0);
  fireEvent.click(screen.getByRole("button", { name: "plugin.market.mirror.save" }));
  await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
  expect(saveOfficialMirror).toHaveBeenCalledWith({ mode: "preset", preset: "jsdmirror" });
});

it("can restore the default when the saved mirror reports an error", async () => {
  vi.mocked(fetchOfficialMirror).mockResolvedValue({
    ...defaultSettings,
    mirror: { mode: "custom", baseUrl: "https://offline.example" },
    error: "Mirror unavailable",
  });
  vi.mocked(saveOfficialMirror).mockResolvedValue(defaultSettings);
  const onSaved = vi.fn();
  render(<OfficialMarketMirrorModal onClose={vi.fn()} onSaved={onSaved} />);
  expect(await screen.findByText("Mirror unavailable")).toBeTruthy();
  fireEvent.click(screen.getByRole("radio", { name: "plugin.market.mirror.default" }));
  fireEvent.click(screen.getByRole("button", { name: "plugin.market.mirror.save" }));
  await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
  expect(saveOfficialMirror).toHaveBeenCalledWith({ mode: "default" });
});
