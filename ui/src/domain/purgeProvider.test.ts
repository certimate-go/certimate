import { afterEach, describe, expect, it } from "vitest";

import { type PluginCatalogEntry } from "@/api/plugincatalog";
import { applyPluginCatalog } from "@/domain/pluginCatalog";
import { deploymentProvidersMap, purgeProvidersMap } from "@/domain/provider";
import { getPurgeProvider, listPurgeProviders, normalizePurgeProviderType } from "@/domain/purgeProvider";

const legacyProvider = "baiducloud-cert";
const canonicalProvider = `${legacyProvider}-purger`;

const pluginEntry = (overrides: Partial<PluginCatalogEntry> = {}): PluginCatalogEntry => ({
  source: "plugin-dir",
  capability: "purge",
  providerType: canonicalProvider,
  accessProviderType: "baiducloud",
  ownsAccess: false,
  category: "",
  displayNameKey: "plugin.baiducloud-cert-purger.name",
  accessDisplayNameKey: "",
  ...overrides,
});

afterEach(() => applyPluginCatalog([]));

describe("normalizePurgeProviderType", () => {
  it("rewrites legacy id only when the plugin entry exists", () => {
    expect(normalizePurgeProviderType(legacyProvider)).toBe(legacyProvider);

    applyPluginCatalog([pluginEntry()]);
    expect(normalizePurgeProviderType(legacyProvider)).toBe(canonicalProvider);
  });
});

describe("getPurgeProvider", () => {
  it("resolves legacy id to installed plugin entry", () => {
    applyPluginCatalog([pluginEntry()]);

    const provider = getPurgeProvider(legacyProvider);
    expect(provider?.type).toBe(canonicalProvider);
    expect(provider?.source).toBe("plugin");
    expect(provider?.provider).toBe("baiducloud");
  });

  it("returns undefined when the plugin is absent or the id is unknown", () => {
    expect(getPurgeProvider(legacyProvider)).toBeUndefined();
    expect(getPurgeProvider(canonicalProvider)).toBeUndefined();
    expect(getPurgeProvider("never-heard-of")).toBeUndefined();
    expect(getPurgeProvider(void 0)).toBeUndefined();
  });
});

describe("applyPluginCatalog with purge entries", () => {
  it("adds purge plugins", () => {
    applyPluginCatalog([pluginEntry()]);

    expect(purgeProvidersMap.get(canonicalProvider)?.source).toBe("plugin");
  });

  it("removes plugin purge entries on refresh", () => {
    applyPluginCatalog([pluginEntry()]);
    applyPluginCatalog([]);

    expect(purgeProvidersMap.has(canonicalProvider)).toBe(false);
    expect(getPurgeProvider(legacyProvider)).toBeUndefined();
  });

  it("does not register purge plugins as deployment providers", () => {
    applyPluginCatalog([pluginEntry()]);

    expect(deploymentProvidersMap.has(canonicalProvider)).toBe(false);
  });
});

describe("listPurgeProviders", () => {
  const providerType = "aliyun-cas-purger";

  it("lists only loaded purge plugins", () => {
    expect(listPurgeProviders()).toEqual([]);

    applyPluginCatalog([pluginEntry({ providerType, accessProviderType: "aliyun" })]);

    expect(listPurgeProviders().map((provider) => provider.type)).toEqual([providerType]);
  });

  it("offers no fallback after a purge plugin is uninstalled", () => {
    applyPluginCatalog([pluginEntry({ providerType, accessProviderType: "aliyun" })]);
    applyPluginCatalog([]);

    expect(listPurgeProviders()).toEqual([]);
  });
});
