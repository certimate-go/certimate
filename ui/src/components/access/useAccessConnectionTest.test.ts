import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { type FormInstance } from "antd";
import { afterEach, expect, it, vi } from "vitest";

import { fetchAccessTestCapabilities, testAccess } from "@/api/accesses";

import useAccessConnectionTest from "./useAccessConnectionTest";

vi.mock("@/api/accesses", () => ({ fetchAccessTestCapabilities: vi.fn(), testAccess: vi.fn() }));
vi.mock("@/stores/pluginCatalog", () => ({ usePluginCatalogStore: () => 1 }));
vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

const createTest = async (config: Record<string, unknown>, mode: "create" | "update" = "update") => {
  const formInst = { getFieldsValue: () => ({ config }), setFieldsValue: vi.fn(), setFieldValue: vi.fn() } as unknown as FormInstance;
  vi.mocked(fetchAccessTestCapabilities).mockResolvedValue({
    provider: "ssh",
    supported: true,
    source: "core",
    ownerProviderType: "",
    scope: ["connect", "auth"],
    reasonCode: "",
  });
  vi.mocked(testAccess).mockResolvedValue({ status: "failed", reasonCode: "ssh_host_key_failed", items: [], diagnostics: [] });
  const { result } = renderHook(() => useAccessConnectionTest({ formInst, mode, provider: "ssh", recordId: "stored-id" }));
  await waitFor(() => expect(result.current.supported).toBe(true));
  return { result, formInst };
};

const pinned = { hostKeyCheckPolicy: "strict", hostKey: "ssh-ed25519 test" };

it("checks saved SSH credentials without modifying the form", async () => {
  const { result, formInst } = await createTest({ ...pinned, jumpServers: [pinned] });
  await act(() => result.current.run());
  expect(testAccess).toHaveBeenCalledWith({ source: "stored", accessId: "stored-id" });
  expect(formInst.setFieldValue).not.toHaveBeenCalled();
  expect(result.current.result?.reasonCode).toBe("ssh_host_key_failed");
});

it("checks the draft public key after the form changes", async () => {
  const { result } = await createTest(pinned);
  act(() => result.current.notifyConnectionConfigChanged());
  await act(() => result.current.run());
  expect(testAccess).toHaveBeenCalledWith({ source: "draft", provider: "ssh", config: pinned });
});

it("ignores a result when the configuration changes during the check", async () => {
  const { result } = await createTest(pinned, "create");
  vi.mocked(testAccess).mockImplementation(async () => {
    result.current.notifyConnectionConfigChanged();
    return { status: "failed", reasonCode: "ssh_host_key_failed", items: [], diagnostics: [] };
  });
  await act(() => result.current.run());
  expect(result.current.result).toBeUndefined();
});
