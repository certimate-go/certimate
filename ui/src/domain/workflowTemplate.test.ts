import { describe, expect, it } from "vitest";
import type { WorkflowGraph } from "./workflow";
import { type WorkflowTemplateParam, bindField, bindingsFor, moveParameter, pruneBindings, stripBindings, unbindField } from "./workflowTemplate";

const parameter = (field: string, ...ids: string[]): WorkflowTemplateParam => ({
  id: field,
  title: field,
  required: true,
  bindings: ids.map((nodeId) => ({ nodeId, field })),
});

describe("workflow templates", () => {
  it("shares and detaches credentials without losing a consumer or its default", () => {
    const shared = { ...parameter("providerAccessId", "cdn"), defaultValue: "account" };
    const target = { nodeId: "lb", field: "providerAccessId" };
    const joined = bindField([shared], target, shared);
    expect(joined).toHaveLength(1);
    expect(joined[0].bindings).toHaveLength(2);
    const split = bindField(joined, target, { ...joined[0], id: "lbAccess" });
    expect(split).toEqual([shared, { ...shared, id: "lbAccess", bindings: [target] }]);
    expect(shared.bindings).toHaveLength(1);
  });
  it("reorders parameters across nodes without changing their bindings", () => {
    const params = [parameter("domains", "apply"), parameter("message", "mail"), parameter("providerAccessId", "ssh")];
    const moved = moveParameter(params, 2, 0);
    expect(moved).toEqual([params[2], params[0], params[1]]);
    expect(moveParameter(moved, 0, -1)).toBe(moved);
  });
  it("strips a provider together with credentials and settings without modifying the source workflow", () => {
    const config = {
      provider: "cloudflare",
      providerAccessId: "dns",
      providerConfig: { zoneId: "private" },
      caProvider: "letsencrypt",
      domains: "*.example.org",
    };
    const graph: WorkflowGraph = { nodes: [{ id: "apply", type: "bizApply", data: { config } }] };
    const snapshot = stripBindings(graph, [parameter("provider", "apply"), parameter("domains", "apply")]);
    expect(snapshot.nodes[0].data.config).toEqual({ caProvider: "letsencrypt" });
    expect(config.providerConfig.zoneId).toBe("private");
    expect(config.providerAccessId).toBe("dns");
  });
  it("keeps fixed settings in nested failure branches", () => {
    const graph: WorkflowGraph = {
      nodes: [
        {
          id: "catch",
          type: "catchBlock",
          data: {},
          blocks: [
            {
              id: "mail",
              type: "bizNotify",
              data: {
                config: {
                  provider: "email",
                  providerAccessId: "fixed",
                  providerConfig: { format: "plain", receiverAddress: "ops@example.org" },
                  message: "old",
                },
              },
            },
          ],
        },
      ],
    };
    const snapshot = stripBindings(graph, [parameter("providerConfig.receiverAddress", "mail"), parameter("message", "mail")]);
    expect(snapshot.nodes[0].blocks?.[0].data.config).toEqual({ provider: "email", providerAccessId: "fixed", providerConfig: { format: "plain" } });
  });
  it("keeps other consumers when replacing a provider or deleting a node", () => {
    const params = [parameter("providerAccessId", "cdn", "lb"), parameter("providerConfig.domain", "cdn"), parameter("skipOnLastSucceeded", "cdn")];
    const rest = unbindField(params, "cdn", "provider");
    expect(bindingsFor(rest, "cdn").map((b) => b.field)).toEqual(["skipOnLastSucceeded"]);
    expect(pruneBindings(rest, { nodes: [{ id: "lb", type: "bizDeploy", data: {} }] })).toEqual([parameter("providerAccessId", "lb")]);
    expect(params[0].bindings).toHaveLength(2);
  });
});
