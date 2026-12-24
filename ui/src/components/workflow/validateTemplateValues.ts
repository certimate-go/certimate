import type { z } from "zod";

import { deriveZodSchema } from "@/components/provider/schema/schemaValidation";
import { type WorkflowTemplateDraft, bindingsFor, coversField, templateNodes } from "@/domain/workflowTemplate";
import i18n from "@/i18n";

import Apply from "./designer/forms/BizApplyNodeConfigForm";
import Deploy from "./designer/forms/BizDeployNodeConfigForm";
import Monitor from "./designer/forms/BizMonitorNodeConfigForm";
import Notify from "./designer/forms/BizNotifyNodeConfigForm";
import Purge from "./designer/forms/BizPurgeNodeConfigForm";
import Upload from "./designer/forms/BizUploadNodeConfigForm";
import Delay from "./designer/forms/DelayNodeConfigForm";
import { getTemplateSchema } from "./designer/forms/templateFields";

const forms: Record<string, { getSchema: (options: Record<string, never>) => z.ZodType }> = {
  bizApply: Apply,
  bizDeploy: Deploy,
  bizMonitor: Monitor,
  bizNotify: Notify,
  bizPurge: Purge,
  bizUpload: Upload,
  delay: Delay,
};

// Validate the complete configuration, including fields hidden by the template.
// The server independently resolves the bindings from the stored template.
export async function validateTemplateValues(template: WorkflowTemplateDraft, params: Record<string, unknown>) {
  for (const node of templateNodes(template.graph)) {
    const config = { ...node.data.config };
    const options = { ...(config.providerConfig as Record<string, unknown>) };
    const bindings = bindingsFor(template.params, node.id);
    for (const { field, param } of bindings) {
      const v = params[param.id] ?? param.defaultValue;
      if (field === "provider" || field === "caProvider") {
        const group = v as Record<string, unknown>;
        config[field] = group.provider;
        config[field + "AccessId"] = group.providerAccessId;
        if (field === "provider") Object.assign(options, group.providerConfig);
      } else if (field.startsWith("providerConfig.")) options[field.split(".")[1]] = v;
      else config[field] = v;
    }
    config.providerConfig = options;
    const provider = String(config.provider ?? "");
    const env = await getTemplateSchema(node, provider);
    if (provider && !env && config.challengeType !== "dns-persist-01")
      throw new Error([node.data.name, provider, i18n.t("common.text.nodata_failed")].join(" · "));
    const nested = env ? deriveZodSchema(env) : undefined;
    for (const [prefix, result] of [
      ["", forms[node.type]?.getSchema({}).safeParse(config)],
      ["providerConfig.", nested?.safeParse(options)],
    ] as const) {
      if (!result || result.success) continue;
      const issue = result.error.issues[0];
      const field = prefix + String(issue.path[0] ?? "");
      const label = bindings.find((b) => coversField(b.field, field))?.param.title;
      throw new Error(`${[node.data.name, label].filter(Boolean).join(" · ")} — ${issue.message}`);
    }
  }
}
