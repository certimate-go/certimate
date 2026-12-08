import { type PurgeProvider, purgeProvidersMap } from "./provider";

export const getPurgeProvider = (provider: string | null | undefined): PurgeProvider | undefined => {
  if (!provider) return undefined;
  return purgeProvidersMap.get(provider) ?? (provider.endsWith("-purger") ? undefined : purgeProvidersMap.get(`${provider}-purger`));
};

export const normalizePurgeProviderType = (provider: string): string => getPurgeProvider(provider)?.type ?? provider;

export const listPurgeProviders = (): PurgeProvider[] => Array.from(purgeProvidersMap.values());
