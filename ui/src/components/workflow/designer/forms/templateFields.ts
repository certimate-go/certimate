import { type ProviderSchemaEnvelope, type SchemaCategory, type SchemaColumn, getProviderSchema } from "@/api/providerschema";
import { useProviderSchema } from "@/components/provider/schema/useProviderSchema";
import type { AccessModel } from "@/domain/access";
import {
  acmeHttp01ProvidersMap,
  caProvidersMap,
  deploymentProvidersMap,
  getACMEDns01Provider,
  matchesACMEDns01Access,
  notificationProvidersMap,
} from "@/domain/provider";
import { getPurgeProvider } from "@/domain/purgeProvider";
import { WORKFLOW_KEY_ALGORITHMS, type WorkflowNode } from "@/domain/workflow";

const categories: Record<string, SchemaCategory> = { bizApply: "apply", bizDeploy: "deploy", bizNotify: "notify", bizPurge: "purge" };

export function getProvider(node: WorkflowNode, provider: string, ca = false) {
  if (ca) return caProvidersMap.get(provider);
  switch (node.type) {
    case "bizApply":
      return node.data.config?.challengeType === "http-01" ? acmeHttp01ProvidersMap.get(provider) : getACMEDns01Provider(provider);
    case "bizDeploy":
      return deploymentProvidersMap.get(provider);
    case "bizNotify":
      return notificationProvidersMap.get(provider);
    case "bizPurge":
      return getPurgeProvider(provider);
  }
}

export const getTemplateSchema = (node: WorkflowNode, provider: string) => {
  const category = categories[node.type];
  return category && provider ? getProviderSchema(getProvider(node, provider)?.type ?? provider, category) : Promise.resolve(null);
};

export function useTemplateSchema(node: WorkflowNode, provider: string) {
  return useProviderSchema(getProvider(node, provider)?.type ?? provider, categories[node.type]);
}

export function nodeCaption(node: WorkflowNode, t: (key: string) => string) {
  const provider = node.data.config?.provider;
  const label = typeof provider === "string" ? getProvider(node, provider)?.name : undefined;
  return [node.data.name || node.id, label && t(label)].filter(Boolean).join(" · ");
}

export async function canShare(node: WorkflowNode, other: WorkflowNode, field: string, source: string) {
  if (field !== source) {
    const acceptsEmail = async (n: WorkflowNode, key: string) => {
      if (key === "contactEmail") return true;
      if (!key.startsWith("providerConfig.")) return false;
      const schema = await getTemplateSchema(n, String(n.data.config?.provider ?? ""));
      return fieldControl(key, schema)?.validateWhen?.some((rule) => !rule.field && rule.validator === "email") ?? false;
    };
    return (await acceptsEmail(node, field)) && acceptsEmail(other, source);
  }
  if (field === "providerAccessId" || field === "caProviderAccessId") {
    if ((node.type === "bizNotify") !== (other.type === "bizNotify")) return false;
    const ca = field === "caProviderAccessId";
    const access = (n: WorkflowNode) => getProvider(n, String(n.data.config?.[ca ? "caProvider" : "provider"]), ca)?.provider;
    return !!access(node) && access(node) === access(other);
  }
  if (node.type !== other.type) return false;
  if (field === "provider") return node.data.config?.challengeType === other.data.config?.challengeType;
  if (field.startsWith("providerConfig.")) return node.data.config?.provider === other.data.config?.provider;
  return true;
}

export function isSecret(field: string, col?: SchemaColumn) {
  return !!col?.secret || col?.valueType === "secret" || field === "keyContent" || field === "privateKey";
}

export function fieldControl(field: string, env?: ProviderSchemaEnvelope | null): SchemaColumn | undefined {
  const [key, leaf] = field.split(".");
  if (leaf) return env?.schema.columns.find((col) => col.name === leaf);
  const col: SchemaColumn = { name: key, valueType: "text" };
  if (field === "keyAlgorithm") {
    col.valueType = "select";
    col.options = WORKFLOW_KEY_ALGORITHMS.map((value) => ({ value }));
  } else if (isSecret(field)) col.valueType = "secret";
  else if (/^(disable|skipOn)|SkipTlsVerify$/.test(key)) col.valueType = "switch";
  else if (
    [
      "port",
      "wait",
      "dnsPropagationWait",
      "dnsPropagationTimeout",
      "dnsPropagationPollingInterval",
      "dnsTTL",
      "httpDelayWait",
      "expiredDays",
      "skipBeforeExpiryDays",
    ].includes(key)
  )
    col.valueType = "number";
  return col;
}

export function matchesAccess(node: WorkflowNode, provider: string, access: AccessModel, ca: boolean) {
  const reserve = ca ? "ca" : node.type === "bizNotify" ? "notif" : "";
  if ((access.reserve ?? "") !== reserve) return false;
  if (!ca && node.type === "bizApply" && node.data.config?.challengeType === "dns-01") return matchesACMEDns01Access(provider, access.provider);
  return getProvider(node, provider, ca)?.provider === access.provider;
}

export const valueKey = (id: string) => "param_" + id;
