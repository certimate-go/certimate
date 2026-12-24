import { useEffect, useState } from "react";
import { type ProviderSchemaEnvelope, type SchemaCategory, getProviderSchema } from "@/api/providerschema";
import { usePluginCatalogStore } from "@/stores/pluginCatalog";

// undefined is loading. Never present a previous provider's controls as the new selection.
export function useProviderSchema(provider: string | null | undefined, category: SchemaCategory) {
  const version = usePluginCatalogStore((s) => s.version);
  const [loaded, setLoaded] = useState<{ provider: string; category: SchemaCategory; version: number; schema: ProviderSchemaEnvelope | null }>();
  useEffect(() => {
    if (!provider) return;
    let active = true;
    void getProviderSchema(provider, category).then((schema) => {
      if (active) setLoaded({ provider, category, version, schema });
    });
    return () => {
      active = false;
    };
  }, [provider, category, version]);
  if (!provider) return null;
  return loaded?.provider === provider && loaded.category === category && loaded.version === version ? loaded.schema : undefined;
}

export const schemaReadyRule = (provider: string | null | undefined, schema: ProviderSchemaEnvelope | null | undefined, t: (k: string) => string) => ({
  validateTrigger: [],
  validator: async () => {
    if (provider && !schema) throw new Error(t(schema === undefined ? "common.text.loading" : "common.text.nodata_failed"));
  },
});
