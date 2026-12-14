import dayjs from "dayjs";
import { z } from "zod";

import { type CertificateModel } from "@/domain/certificate";

import { COLLECTION_NAME_CERTIFICATE, COLLECTION_NAME_CERTIFICATE_SUMMARY, COLLECTION_NAME_WORKFLOW_OUTPUT_CERTIFICATE, getPocketBase } from "../_pocketbase";

const pb = getPocketBase();
const pbco = pb.collection(COLLECTION_NAME_CERTIFICATE);
const pbSummary = pb.collection(COLLECTION_NAME_CERTIFICATE_SUMMARY);
const pbWorkflowOutput = pb.collection(COLLECTION_NAME_WORKFLOW_OUTPUT_CERTIFICATE);

const _commonFields = [
  "id",
  "source",
  "serialNumber",
  "subjectName",
  "subjectAltNames",
  "issuerName",
  "issuerOrg",
  "keyAlgorithm",
  "validationPolicy",
  "validityNotBefore",
  "validityNotAfter",
  "validityInterval",
  "isRenewed",
  "isRevoked",
  "workflowRef",
  "created",
  "updated",
  "deleted",
];
const _expandFields = ["expand.workflowRef.id", "expand.workflowRef.name", "expand.workflowRef.description"];

export const certificateListStateSchema = z.enum(["", "expiringSoon", "expiringWithoutReplacement", "expired"]);
export type CertificateListState = z.infer<typeof certificateListStateSchema>;

const certificateListItemSchema = z.object({
  id: z.string(),
  source: z.string(),
  subjectName: z.string(),
  subjectAltNames: z.string(),
  issuerOrg: z.string(),
  keyAlgorithm: z.string(),
  validationPolicy: z.string(),
  validityNotBefore: z.string(),
  validityNotAfter: z.string(),
  isRevoked: z.boolean(),
  workflowRef: z.string(),
  workflowName: z.string(),
  created: z.string(),
  replacementId: z.string(),
  expiryState: z.enum(["", "expiringSoon", "expired"]),
});
export type CertificateListItem = z.infer<typeof certificateListItemSchema>;

const certificateListSchema = z.object({
  items: z.array(certificateListItemSchema),
  totalItems: z.number(),
});

export const list = async ({
  keyword,
  state,
  workflowId,
  sort = "-created",
  page = 1,
  perPage = 10,
}: {
  keyword?: string;
  state?: CertificateListState;
  workflowId?: string;
  sort?: string;
  page?: number;
  perPage?: number;
}) => {
  const filters: string[] = [];
  if (workflowId) {
    filters.push(pb.filter("workflowRef = {:workflowId}", { workflowId }));
  }
  if (keyword) {
    filters.push(pb.filter("(id = {:keyword} || serialNumber = {:keyword} || subjectAltNames ~ {:keyword})", { keyword }));
  }
  if (state === "expiringWithoutReplacement") {
    filters.push("expiryState = 'expiringSoon' && replacementId = ''");
  } else if (state) {
    filters.push(pb.filter("expiryState = {:state}", { state }));
  }

  const collection = workflowId ? pbWorkflowOutput : pbSummary;
  const response = await collection.getList(page, perPage, {
    fields: Object.keys(certificateListItemSchema.shape).join(","),
    filter: filters.join(" && "),
    sort: `${sort},${sort.startsWith("-") ? "-" : ""}id`,
    requestKey: null,
  });
  return certificateListSchema.parse(response);
};

export const listByWorkflowRunId = async (workflowRunId: string) => {
  const list = await pbco.getFullList<CertificateModel>({
    batch: 65535,
    fields: [..._commonFields, ..._expandFields, "certificate", "privateKey"].join(","),
    filter: pb.filter("workflowRunRef={:workflowRunId}", { workflowRunId }),
    sort: "created",
    requestKey: null,
  });
  return {
    totalItems: list.length,
    items: list,
  };
};

export const get = async (id: string) => {
  return pbco.getOne<CertificateModel>(id, {
    expand: ["workflowRef"].join(","),
    fields: ["*", ..._expandFields].join(","),
    requestKey: null,
  });
};

export const remove = async (record: MaybeModelRecordWithId<CertificateModel> | MaybeModelRecordWithId<CertificateModel>[]) => {
  const deletedAt = dayjs.utc().format("YYYY-MM-DD HH:mm:ss");

  if (Array.isArray(record)) {
    const batch = pb.createBatch();
    for (const item of record) {
      batch.collection(COLLECTION_NAME_CERTIFICATE).update(item.id, { deleted: deletedAt });
    }
    const res = await batch.send();
    return res.every((e) => e.status >= 200 && e.status < 400);
  } else {
    await pbco.update<CertificateModel>(record.id!, { deleted: deletedAt });
    return true;
  }
};
