import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { type FormInstance } from "antd";
import { afterEach, expect, it, vi } from "vitest";

import { fetchAccessTestCapabilities, testAccess } from "@/api/accesses";
import { get as getAccess } from "@/api/collections/access";
import { type AccessModel } from "@/domain/access";

import useAccessConnectionTest from "./useAccessConnectionTest";

vi.mock("@/api/accesses", () => ({ fetchAccessTestCapabilities: vi.fn(), testAccess: vi.fn() }));
vi.mock("@/api/collections/access", () => ({ get: vi.fn() }));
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

const pinned = { hostKeyVerification: "strict", hostKeyFingerprint: "SHA256:verified" };
const tofu = { hostKeyVerification: "tofu" };

it("refreshes a pinned jump server even when the target check fails", async () => {
  const { result, formInst } = await createTest({ ...pinned, jumpServers: [tofu] });
  const config = { ...pinned, jumpServers: [pinned] };
  vi.mocked(getAccess).mockResolvedValue({ provider: "ssh", config } as AccessModel);
  await act(() => result.current.run());
  expect(testAccess).toHaveBeenCalledWith({ source: "stored", accessId: "stored-id" });
  expect(getAccess).toHaveBeenCalledWith("stored-id");
  expect(formInst.setFieldValue).toHaveBeenCalledWith("config", config);
  expect(result.current.result?.reasonCode).toBe("ssh_host_key_failed");
});

it("does not overwrite a stale form when the refresh completes", async () => {
  const { result, formInst } = await createTest(tofu);
  vi.mocked(getAccess).mockImplementation(async () => {
    result.current.notifyConnectionConfigChanged();
    return { provider: "ssh", config: pinned } as AccessModel;
  });
  await act(() => result.current.run());
  expect(getAccess).toHaveBeenCalledOnce();
  expect(formInst.setFieldValue).not.toHaveBeenCalled();
  expect(result.current.result).toBeUndefined();
});

it.each([
  ["create", tofu],
  ["update", pinned],
] as const)("skips the refresh for %s without stored first use", async (mode, config) => {
  const { result, formInst } = await createTest(config, mode);
  await act(() => result.current.run());
  expect(getAccess).not.toHaveBeenCalled();
  expect(formInst.setFieldValue).not.toHaveBeenCalled();
});
