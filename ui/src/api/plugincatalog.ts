import { get as httpGet } from "./_api";

export interface PluginCatalogEntry {
  capability: string;
  providerType: string;
  providerAliases?: string[];
  accessProviderType: string;
  ownsAccess: boolean;
  category: string;
  displayNameKey: string;
  accessDisplayNameKey: string;
  icon?: string;
  i18n?: Record<string, Record<string, string>>;
  accessUsages?: string[];
}

export const listPluginCatalog = async (): Promise<PluginCatalogEntry[]> => {
  const resp = await httpGet<PluginCatalogEntry[]>({
    url: "/api/plugin-catalog",
  });
  return resp.data ?? [];
};
