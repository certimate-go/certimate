import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import FilterSearch, { type FilterSearchValue } from "./FilterSearch";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string, params?: { filter: string }) => params?.filter ?? key, i18n: { language: "en" } }),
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
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const renderSearch = (value: FilterSearchValue) => {
  const onSearch = vi.fn();
  render(
    <FilterSearch
      placeholder="Search tickets"
      value={value}
      fields={[
        { key: "owner", label: "Owner", options: [{ value: "42", label: "Alice" }] },
        {
          key: "state",
          label: "State",
          options: [
            { value: "open", label: "Open" },
            { value: "closed", label: "Closed" },
          ],
        },
      ]}
      onSearch={onSearch}
    />
  );
  const input = screen.getByRole("combobox");
  fireEvent.focus(input);
  return { input, onSearch };
};

it("completes fields and values by keyboard without submitting a partial query", async () => {
  const { input, onSearch } = renderSearch({ keyword: "network", filters: {} });
  const selectFirst = () => {
    for (const [key, keyCode] of [
      ["ArrowDown", 40],
      ["Enter", 13],
    ] as const) {
      fireEvent.keyDown(input, { key, keyCode, which: keyCode });
      fireEvent.keyUp(input, { key, keyCode, which: keyCode });
    }
  };
  await screen.findByText("Owner");
  selectFirst();
  expect(input).toHaveValue("network owner:");
  expect(onSearch).not.toHaveBeenCalled();
  await screen.findByText("Alice");
  selectFirst();
  expect(onSearch).toHaveBeenCalledExactlyOnceWith({ keyword: "network", filters: { owner: "42" } }, undefined);
});

it("accepts labels and repeated fields, preserving unknown terms as keywords", () => {
  const { input, onSearch } = renderSearch({ keyword: "", filters: {} });
  fireEvent.change(input, { target: { value: "owner:Alice state:open before:today state:closed state:missing" } });
  fireEvent.click(screen.getByRole("button", { name: "search" }));
  expect(onSearch).toHaveBeenCalledExactlyOnceWith({ keyword: "before:today state:missing", filters: { owner: "42", state: "closed" } }, undefined);
});

it("cancels a pending field and removes a single tag without dropping the keyword", async () => {
  const { input, onSearch } = renderSearch({ keyword: "network", filters: { owner: "42", state: "open" } });
  fireEvent.click(await screen.findByText("owner:"));
  fireEvent.keyDown(input, { key: "Escape", which: 27 });
  expect(input).toHaveValue("network");
  expect(onSearch).not.toHaveBeenCalled();
  fireEvent.keyDown(screen.getByRole("button", { name: "Owner" }), { key: "Enter", which: 13 });
  expect(onSearch).toHaveBeenCalledExactlyOnceWith({ keyword: "network", filters: { state: "open" } }, undefined);
});
