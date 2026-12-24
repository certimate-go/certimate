import { getI18n } from "react-i18next";
import { Immer } from "immer";
import { nanoid } from "nanoid";
import { parse as parseYaml, stringify as stringifyYaml } from "yaml";

import { type WorkflowRunModel } from "./workflowRun";

export interface WorkflowModel extends BaseModel {
  name: string;
  description?: string;
  trigger: string;
  triggerCron?: string;
  enabled?: boolean;
  graphDraft?: WorkflowGraph;
  graphContent?: WorkflowGraph;
  hasDraft?: boolean;
  hasContent?: boolean;
  lastRunRef?: string;
  lastRunStatus?: string;
  lastRunTime?: string;
  expand?: {
    lastRunRef?: Pick<WorkflowRunModel, "id" | "status" | "trigger" | "startedAt" | "endedAt" | "error">;
  };
}

export interface WorkflowGraph {
  nodes: WorkflowNode[];
}

export const WORKFLOW_TRIGGERS = Object.freeze({
  SCHEDULED: "scheduled",
  MANUAL: "manual",
} as const);

export type WorkflowTriggerType = (typeof WORKFLOW_TRIGGERS)[keyof typeof WORKFLOW_TRIGGERS];

// #region Node
export const WORKFLOW_NODE_TYPES = Object.freeze({
  START: "start",
  END: "end",
  DELAY: "delay",
  CONDITION: "condition",
  BRANCHBLOCK: "branchBlock",
  TRYCATCH: "tryCatch",
  TRYBLOCK: "tryBlock",
  CATCHBLOCK: "catchBlock",
  BIZ_APPLY: "bizApply",
  BIZ_UPLOAD: "bizUpload",
  BIZ_MONITOR: "bizMonitor",
  BIZ_DEPLOY: "bizDeploy",
  BIZ_PURGE: "bizPurge",
  BIZ_NOTIFY: "bizNotify",
} as const);

export type WorkflowNodeType = (typeof WORKFLOW_NODE_TYPES)[keyof typeof WORKFLOW_NODE_TYPES];

export type WorkflowNode = {
  id: string;
  type: WorkflowNodeType;
  data: {
    name?: string;
    disabled?: boolean;
    config?: Record<string, unknown>;
    [key: string]: unknown;
  };
  blocks?: WorkflowNode[];
};

export type WorkflowNodeConfigForStart = {
  trigger: string;
  triggerCron?: string;
  triggerSchedule?: WorkflowSimpleSchedule;
};

export type WorkflowSimpleSchedule = {
  intervalDays: number;
  timePoints: string[];
};

export const defaultNodeConfigForStart = (): Partial<WorkflowNodeConfigForStart> => {
  return {
    trigger: WORKFLOW_TRIGGERS.MANUAL,
    triggerSchedule: {
      intervalDays: 1,
      timePoints: ["00:00"],
    },
  };
};

export type WorkflowNodeConfigForDelay = {
  wait?: number;
};

export const defaultNodeConfigForDelay = (): Partial<WorkflowNodeConfigForDelay> => {
  return {};
};

export type WorkflowNodeConfigForBranchBlock = {
  expression?: Expr;
};

export const defaultNodeConfigForBranchBlock = (): Partial<WorkflowNodeConfigForBranchBlock> => {
  return {};
};

export const WORKFLOW_KEY_ALGORITHMS = ["RSA2048", "RSA3072", "RSA4096", "RSA8192", "EC256", "EC384"] as const;

export type WorkflowNodeConfigForBizApply = {
  identifier: "domain" | "ip";
  domains: string;
  ipaddrs: string;
  contactEmail: string;
  challengeType: string;
  dnsPersistAccountId?: string;
  provider: string;
  providerAccessId: string;
  providerConfig?: Record<string, unknown>;
  caProvider?: string;
  caProviderAccessId?: string;
  caProviderConfig?: Record<string, unknown>;
  keySource: string;
  keyAlgorithm: string;
  keyContent?: string;
  validityLifetime?: string;
  acmeProfile?: string;
  nameservers?: string;
  dnsPropagationWait?: number;
  dnsPropagationTimeout?: number;
  dnsPropagationPollingInterval?: number;
  dnsTTL?: number;
  httpDelayWait?: number;
  disableFollowCNAME?: boolean;
  disableARI?: boolean;
  skipBeforeExpiryDays: number;
};

export const defaultNodeConfigForBizApply = (): Partial<WorkflowNodeConfigForBizApply> => {
  return {
    challengeType: "dns-01" as const,
    keySource: "auto" as const,
    keyAlgorithm: "EC384" as const,
    skipBeforeExpiryDays: 30,
  };
};

export type WorkflowNodeConfigForBizUpload = {
  source: string;
  certificate: string;
  privateKey: string;
  certificateUrlSkipTlsVerify?: boolean;
  privateKeyUrlSkipTlsVerify?: boolean;
};

export const defaultNodeConfigForBizUpload = (): Partial<WorkflowNodeConfigForBizUpload> => {
  return {
    source: "form" as const,
    certificateUrlSkipTlsVerify: false,
    privateKeyUrlSkipTlsVerify: false,
  };
};

export type WorkflowNodeConfigForBizMonitor = {
  host: string;
  port: number;
  domain?: string;
  requestPath?: string;
};

export const defaultNodeConfigForBizMonitor = (): Partial<WorkflowNodeConfigForBizMonitor> => {
  return {
    host: "",
    port: 443,
    requestPath: "/",
  };
};

export type WorkflowNodeConfigForBizDeploy = {
  certificateOutputNodeId: string;
  provider: string;
  providerAccessId?: string;
  providerConfig?: Record<string, unknown>;
  skipOnLastSucceeded: boolean;
};

export const defaultNodeConfigForBizDeploy = (): Partial<WorkflowNodeConfigForBizDeploy> => {
  return {
    skipOnLastSucceeded: true,
  };
};

export type WorkflowNodeConfigForBizPurge = {
  provider: string;
  providerAccessId?: string;
  providerConfig?: Record<string, unknown>;
  expiredDays?: number;
};

export const defaultNodeConfigForBizPurge = (): Partial<WorkflowNodeConfigForBizPurge> => {
  return {
    expiredDays: 0,
  };
};

export type WorkflowNodeConfigForBizNotify = {
  subject: string;
  message: string;
  provider: string;
  providerAccessId: string;
  providerConfig?: Record<string, unknown>;
  skipOnAllPrevSkipped?: boolean;
};

export const defaultNodeConfigForBizNotify = (): Partial<WorkflowNodeConfigForBizNotify> => {
  return {};
};

export const newNodeId = (): string => {
  return nanoid()
    .replace(/^[_-]+/g, "")
    .replace(/[_-]+$/g, "");
};

export const newNode = (type: WorkflowNodeType, { i18n = getI18n() }: { i18n?: ReturnType<typeof getI18n> } = {}): WorkflowNode => {
  const { t } = i18n;

  switch (type) {
    case WORKFLOW_NODE_TYPES.START:
      return {
        id: newNodeId(),
        type: type,
        data: {
          name: t("workflow_node.start.default_name"),
          config: defaultNodeConfigForStart(),
        },
      };

    case WORKFLOW_NODE_TYPES.END:
      return {
        id: newNodeId(),
        type: type,
        data: {
          name: t("workflow_node.end.default_name"),
        },
      };

    case WORKFLOW_NODE_TYPES.DELAY:
      return {
        id: newNodeId(),
        type: type,
        data: {
          name: t("workflow_node.delay.default_name"),
          config: defaultNodeConfigForDelay(),
        },
      };

    case WORKFLOW_NODE_TYPES.CONDITION: {
      const branch1 = newNode(WORKFLOW_NODE_TYPES.BRANCHBLOCK, { i18n });
      branch1.data.name = `${branch1.data.name} 1`;
      const branch2 = newNode(WORKFLOW_NODE_TYPES.BRANCHBLOCK, { i18n });
      branch2.data.name = `${branch2.data.name} 2`;

      return {
        id: newNodeId(),
        type: type,
        data: {
          name: t("workflow_node.condition.default_name"),
          config: defaultNodeConfigForBranchBlock(),
        },
        blocks: [branch1, branch2],
      };
    }

    case WORKFLOW_NODE_TYPES.BRANCHBLOCK:
      return {
        id: newNodeId(),
        type: type,
        blocks: [],
        data: {
          name: t("workflow_node.branch_block.default_name"),
          config: defaultNodeConfigForBranchBlock(),
        },
      };

    case WORKFLOW_NODE_TYPES.TRYCATCH:
      return {
        id: newNodeId(),
        type: type,
        data: {
          name: t("workflow_node.try_catch.default_name"),
        },
        blocks: [newNode(WORKFLOW_NODE_TYPES.TRYBLOCK, { i18n }), newNode(WORKFLOW_NODE_TYPES.CATCHBLOCK, { i18n })],
      };

    case WORKFLOW_NODE_TYPES.TRYBLOCK:
      return {
        id: newNodeId(),
        type: type,
        data: {
          name: "",
        },
        blocks: [],
      };

    case WORKFLOW_NODE_TYPES.CATCHBLOCK:
      return {
        id: newNodeId(),
        type: type,
        blocks: [newNode(WORKFLOW_NODE_TYPES.END, { i18n })],
        data: {
          name: t("workflow_node.catch_block.default_name"),
        },
      };

    case WORKFLOW_NODE_TYPES.BIZ_APPLY:
      return {
        id: newNodeId(),
        type: type,
        data: {
          name: t("workflow_node.apply.default_name"),
          config: defaultNodeConfigForBizApply(),
        },
      };

    case WORKFLOW_NODE_TYPES.BIZ_UPLOAD:
      return {
        id: newNodeId(),
        type: type,
        data: {
          name: t("workflow_node.upload.default_name"),
          config: defaultNodeConfigForBizUpload(),
        },
      };

    case WORKFLOW_NODE_TYPES.BIZ_MONITOR:
      return {
        id: newNodeId(),
        type: type,
        data: {
          name: t("workflow_node.monitor.default_name"),
          config: defaultNodeConfigForBizMonitor(),
        },
      };

    case WORKFLOW_NODE_TYPES.BIZ_DEPLOY:
      return {
        id: newNodeId(),
        type: type,
        data: {
          name: t("workflow_node.deploy.default_name"),
          config: defaultNodeConfigForBizDeploy(),
        },
      };

    case WORKFLOW_NODE_TYPES.BIZ_PURGE:
      return {
        id: newNodeId(),
        type: type,
        data: {
          name: t("workflow_node.purge.default_name"),
          config: defaultNodeConfigForBizPurge(),
        },
      };

    case WORKFLOW_NODE_TYPES.BIZ_NOTIFY:
      return {
        id: newNodeId(),
        type: type,
        data: {
          name: t("workflow_node.notify.default_name"),
          config: defaultNodeConfigForBizNotify(),
        },
      };

    default:
      throw new Error("Invalid value of `nodeType`");
  }
};

export const duplicateNode = (node: WorkflowNode, options?: { withCopySuffix?: boolean }) => {
  return duplicateNodes([node], options)[0];
};

export const duplicateNodes = (nodes: WorkflowNode[], options?: { withCopySuffix?: boolean }) => {
  function duplicate(node: WorkflowNode, { withCopySuffix, nodeIdMap }: { withCopySuffix: boolean; nodeIdMap: Map<string, string> }) {
    const { produce } = new Immer({ autoFreeze: false });
    return produce(node, (draft) => {
      draft.data ??= {};
      draft.id = newNodeId();
      draft.data.name = withCopySuffix ? `${draft.data?.name || ""}-copy` : `${draft.data?.name || ""}`;

      nodeIdMap.set(node.id, draft.id); // 原节点 ID 映射到新节点 ID

      if (draft.blocks) {
        draft.blocks = draft.blocks.map((block) => duplicate(block, { withCopySuffix: false, nodeIdMap }));
      }

      if (draft.data?.config) {
        switch (draft.type) {
          case WORKFLOW_NODE_TYPES.BIZ_DEPLOY:
            {
              const prevNodeId = draft.data.config.certificateOutputNodeId as string;
              if (nodeIdMap.has(prevNodeId)) {
                draft.data.config = {
                  ...draft.data.config,
                  certificateOutputNodeId: nodeIdMap.get(prevNodeId),
                };
              }
            }
            break;

          case WORKFLOW_NODE_TYPES.BRANCHBLOCK:
            {
              const stack = [] as Expr[];
              const expr = draft.data.config.expression as Expr;
              if (expr) {
                stack.push(expr);
                while (stack.length > 0) {
                  const n = stack.pop()!;
                  if ("left" in n) {
                    stack.push(n.left);
                    if ("selector" in n.left) {
                      const prevNodeId = n.left.selector.id;
                      if (nodeIdMap.has(prevNodeId)) {
                        n.left.selector.id = nodeIdMap.get(prevNodeId)!;
                      }
                    }
                  }
                  if ("right" in n) {
                    stack.push(n.right);
                  }
                }

                draft.data.config = {
                  ...draft.data.config,
                  expression: expr,
                };
              }
            }
            break;
        }
      }

      return draft;
    });
  }

  const map = new Map<string, string>();
  return nodes.map((node) => duplicate(node, { withCopySuffix: options?.withCopySuffix ?? true, nodeIdMap: map }));
};
// #endregion

// #region Expression
export enum ExprType {
  Constant = "const",
  Variant = "var",
  Comparison = "comparison",
  Logical = "logical",
  Not = "not",
}

export type ExprValue = string | number | boolean;
export type ExprValueType = "string" | "number" | "boolean";
export type ExprValueSelector = {
  id: string;
  name: string;
  type: ExprValueType;
};

export type ExprComparisonOperator = "gt" | "gte" | "lt" | "lte" | "eq" | "neq";
export type ExprLogicalOperator = "and" | "or" | "not";

export type ConstantExpr = { type: ExprType.Constant; value: string; valueType: ExprValueType };
export type VariantExpr = { type: ExprType.Variant; selector: ExprValueSelector };
export type ComparisonExpr = { type: ExprType.Comparison; operator: ExprComparisonOperator; left: Expr; right: Expr };
export type LogicalExpr = { type: ExprType.Logical; operator: ExprLogicalOperator; left: Expr; right: Expr };
export type NotExpr = { type: ExprType.Not; expr: Expr };
export type Expr = ConstantExpr | VariantExpr | ComparisonExpr | LogicalExpr | NotExpr;
// #endregion

// #region Serialization
export const deserializeGraph = (content: string | undefined, format: "json" | "yaml"): WorkflowGraph | undefined => {
  if (!content?.trim()) return;

  let temp: Record<string, unknown>;
  switch (format) {
    case "json":
      temp = JSON.parse(content);
      break;

    case "yaml":
      temp = parseYaml(content);
      break;
  }

  const deepParse = (item: Record<string, unknown>): WorkflowNode => {
    item = item ?? {};

    const node: WorkflowNode = {
      id: item.id?.toString() ?? "",
      type: (item.type?.toString() ?? "") as WorkflowNodeType,
      data: {
        name: item.name?.toString() ?? "",
        disabled: item.disabled === true || item.disabled === "true",
        config: item.config as Record<string, unknown>,
      },
      blocks: Array.isArray(item.blocks) ? item.blocks.map((block) => deepParse(block)) : [],
    };

    if (item.data != null) {
      Object.entries(item.data).forEach(([k, v]) => {
        if (k === "id" || k === "type" || k === "meta" || k === "blocks") return;
        if (k === "name" || k === "disabled" || k === "config") return;
        node.data[k] = v;
      });
    }

    return node;
  };
  const nodes = Array.from((temp.nodes ?? []) as Array<Record<string, unknown>>).map((item) => deepParse(item));

  return { nodes: nodes };
};

export const serializeGraph = (graph: WorkflowGraph | undefined, format: "json" | "yaml"): string | undefined => {
  if (!graph) return;

  const deepConvert = (node: WorkflowNode): Map<string, unknown> => {
    // 利用 Map 来保证字段序列化的有序性
    const map = new Map<string, unknown>([
      ["id", node.id],
      ["type", node.type],
      ["name", node.data.name],
    ]);

    if (node.data.disabled != null) {
      if (node.data.disabled) {
        map.set("disabled", node.data.disabled);
      }
    }

    if (node.data.config != null) {
      map.set("config", node.data.config);
    }

    if (node.blocks != null) {
      const hasChildren = node.blocks.length > 0;
      if (hasChildren) {
        const children = node.blocks.map((block) => deepConvert(block));
        map.set("blocks", children);
      }
    }

    Object.entries(node.data).forEach(([k, v]) => {
      if (k === "name" || k === "disabled" || k === "config") return;
      map.set(k, v);
    });

    return map;
  };
  const nodes = graph.nodes.map((node) => deepConvert(node));

  let content: string = "";
  switch (format) {
    case "json":
      content = JSON.stringify(
        { ...graph, nodes },
        (_, value) => {
          if (value instanceof Map) {
            return Object.fromEntries(value.entries());
          } else {
            return value;
          }
        },
        2
      );
      break;

    case "yaml":
      content = stringifyYaml(
        { ...graph, nodes },
        {
          indent: 2,
          defaultKeyType: "PLAIN",
          defaultStringType: "QUOTE_DOUBLE",
        }
      );
      break;
  }

  return content;
};

export const validateGraph = (
  content: string | undefined,
  format: "json" | "yaml",
  { i18n = getI18n() }: { i18n?: ReturnType<typeof getI18n> } = {}
): { graph: WorkflowGraph } | { graph?: WorkflowGraph; errors: string[] } => {
  const { t } = i18n;

  const errors: string[] = [];

  let graph: WorkflowGraph | undefined;
  try {
    graph = deserializeGraph(content, format);
  } catch {
    errors.push(t("workflow.props.content.errmsg.invalid"));
    return { graph, errors };
  }

  if (!graph) {
    errors.push(t("workflow.props.content.errmsg.invalid"));
    return { graph, errors };
  }

  if (graph.nodes.at(0)?.type !== WORKFLOW_NODE_TYPES.START) {
    errors.push(t("workflow.props.content.errmsg.first_node_start"));
  }

  if (graph.nodes.at(-1)?.type !== WORKFLOW_NODE_TYPES.END) {
    errors.push(t("workflow.props.content.errmsg.last_node_end"));
  }

  let startNodeId: string | undefined;
  let startNodeDuplicated: boolean = false;
  const nodeIds = new Set<string>();
  const deepValidate = (node: WorkflowNode) => {
    // 验证字段：ID
    if (!/^(?![_-])[a-zA-Z0-9_-]{1,32}$/.test(node.id)) {
      errors.push(t("workflow.props.content.errmsg.invalid_id", { nodeId: node.id }));
    }

    // 验证字段：配置项
    if (node.data.config != null) {
      if (typeof node.data.config !== "object" || Array.isArray(node.data.config)) {
        errors.push(t("workflow.props.content.errmsg.invalid_config", { nodeId: node.id }));
      }
    }

    // 验证节点 ID 是否冲突
    if (nodeIds.has(node.id)) {
      errors.push(t("workflow.props.content.errmsg.conflict_id", { nodeId: node.id }));
    } else {
      nodeIds.add(node.id);
    }

    // 验证开始节点是否重复
    if (node.type === WORKFLOW_NODE_TYPES.START) {
      if (startNodeId) {
        if (!startNodeDuplicated) {
          startNodeDuplicated = true;
          errors.push(t("workflow.props.content.errmsg.duplicate_start"));
        }
      } else {
        startNodeId = node.id;
      }
    }

    // 验证 Condition 分支结构
    if (node.type === WORKFLOW_NODE_TYPES.CONDITION) {
      const blocks = node.blocks ?? [];
      const f1 = Array.isArray(blocks) && blocks.length > 0;
      const f2 = Array.from(blocks).every((block) => block.type === WORKFLOW_NODE_TYPES.BRANCHBLOCK);
      if (!f1 || !f2) {
        errors.push(t("workflow.props.content.errmsg.abnormal_condition_branch", { nodeId: node.id }));
      }
    } else if (node.type === WORKFLOW_NODE_TYPES.BRANCHBLOCK) {
      const blocks = node.blocks ?? [];
      const f1 = Array.isArray(blocks);
      const f2 = Array.from(blocks).every((block) => block.type !== WORKFLOW_NODE_TYPES.BRANCHBLOCK);
      if (!f1 || !f2) {
        errors.push(t("workflow.props.content.errmsg.abnormal_condition_branch", { nodeId: node.id }));
      }
    }

    // 验证 TryCatch 分支结构
    if (node.type === WORKFLOW_NODE_TYPES.TRYCATCH) {
      const blocks = node.blocks ?? [];
      const f1 = Array.isArray(blocks) && blocks.length >= 2;
      const f2 = Array.from(blocks).at(0)?.type === WORKFLOW_NODE_TYPES.TRYBLOCK;
      const f3 = Array.from(blocks).some((block) => block.type === WORKFLOW_NODE_TYPES.CATCHBLOCK);
      if (!f1 || !f2 || !f3) {
        errors.push(t("workflow.props.content.errmsg.abnormal_try_catch_branch", { nodeId: node.id }));
      }
    } else if (node.type === WORKFLOW_NODE_TYPES.TRYBLOCK || node.type === WORKFLOW_NODE_TYPES.CATCHBLOCK) {
      const blocks = node.blocks ?? [];
      const f1 = Array.isArray(blocks);
      const f2 = Array.from(blocks).every((block) => block.type !== WORKFLOW_NODE_TYPES.TRYBLOCK);
      const f3 = Array.from(blocks).every((block) => block.type !== WORKFLOW_NODE_TYPES.CATCHBLOCK);
      if (!f1 || !f2 || !f3) {
        errors.push(t("workflow.props.content.errmsg.abnormal_try_catch_branch", { nodeId: node.id }));
      }
    }

    // 验证子节点
    if (Array.isArray(node.blocks)) {
      node.blocks.forEach((block) => deepValidate(block));
    }
  };
  graph.nodes.forEach((node) => deepValidate(node));

  if (errors.length > 0) {
    return { graph, errors };
  }

  return { graph };
};
// #endregion
