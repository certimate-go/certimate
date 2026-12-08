import { afterEach, expect, it } from "vitest";

import { applyPluginCatalog } from "@/domain/pluginCatalog";
import {
  accessProvidersMap,
  acmeDns01ProvidersMap,
  getACMEDns01Provider,
  getAccessProvider,
  matchesACMEDns01Access,
  notificationProvidersMap,
} from "@/domain/provider";

afterEach(() => applyPluginCatalog([]));

it("resolves an installed DNS alias while listing only the canonical provider", () => {
  const canonical = "demo-cloud-dns";
  const alias = "demo-cloud";
  expect(getACMEDns01Provider(alias)).toBeUndefined();

  applyPluginCatalog([
    {
      capability: "dns",
      providerType: canonical,
      providerAliases: [alias],
      accessProviderType: "cloudflare",
      ownsAccess: false,
      category: "",
      displayNameKey: "plugin.demo-cloud-dns.name",
      accessDisplayNameKey: "",
    },
  ]);

  expect(getACMEDns01Provider(alias)?.type).toBe(canonical);
  expect(matchesACMEDns01Access(alias, "cloudflare")).toBe(true);
  expect(acmeDns01ProvidersMap.has(alias)).toBe(false);

  applyPluginCatalog([]);
  expect(getACMEDns01Provider(alias)).toBeUndefined();
});

it("gets migrated access and workflow providers from the loaded catalog", () => {
  expect(getAccessProvider("powerdns")).toBeUndefined();
  expect(getAccessProvider("dingtalkbot")).toBeUndefined();
  expect(getACMEDns01Provider("akamai-edgedns")).toBeUndefined();

  applyPluginCatalog([
    {
      capability: "dns",
      providerType: "powerdns-dns",
      providerAliases: ["powerdns"],
      accessProviderType: "powerdns-dns",
      ownsAccess: true,
      category: "",
      displayNameKey: "plugin.powerdns-dns.name",
      accessDisplayNameKey: "",
    },
    {
      capability: "notify",
      providerType: "dingtalkbot",
      accessProviderType: "dingtalkbot",
      ownsAccess: true,
      category: "",
      displayNameKey: "plugin.dingtalkbot.name",
      accessDisplayNameKey: "",
    },
  ]);

  expect(getAccessProvider("powerdns")?.type).toBe("powerdns-dns");
  expect(accessProvidersMap.has("powerdns")).toBe(false);
  expect(matchesACMEDns01Access("powerdns-dns", "powerdns")).toBe(true);
  expect(getAccessProvider("dingtalkbot")?.source).toBe("plugin");
  expect(notificationProvidersMap.has("dingtalkbot")).toBe(true);

  applyPluginCatalog([]);
  expect(getAccessProvider("powerdns")).toBeUndefined();
  expect(getACMEDns01Provider("powerdns")).toBeUndefined();
  expect(getAccessProvider("dingtalkbot")).toBeUndefined();
  expect(notificationProvidersMap.has("dingtalkbot")).toBe(false);
});
