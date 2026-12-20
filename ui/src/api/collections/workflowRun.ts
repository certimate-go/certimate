import { type RecordSubscription } from "pocketbase";

import { type WorkflowRunModel } from "@/domain/workflowRun";

import { COLLECTION_NAME_WORKFLOW_OUTPUT, COLLECTION_NAME_WORKFLOW_RUN, getPocketBase } from "../_pocketbase";

const pb = getPocketBase();
const pbco = pb.collection(COLLECTION_NAME_WORKFLOW_RUN);

const _commonFields = ["id", "status", "trigger", "startedAt", "endedAt", "error", "created", "updated", "deleted"];
const _expandFields = ["expand.workflowRef.id", "expand.workflowRef.name", "expand.workflowRef.description"];

export const list = async ({
  workflowId,
  keyword,
  status,
  timerange,
  sort = "-created",
  page = 1,
  perPage = 10,
  expand = false,
}: {
  workflowId?: string;
  keyword?: string;
  status?: string;
  timerange?: [Date | string | null | undefined, Date | string | null | undefined];
  sort?: string;
  page?: number;
  perPage?: number;
  expand?: boolean;
}) => {
  const filters: string[] = [];
  if (workflowId) {
    filters.push(pb.filter("workflowRef={:workflowId}", { workflowId: workflowId }));
  }
  if (keyword) {
    filters.push(pb.filter("id={:keyword}", { keyword: keyword }));
  }
  if (status) {
    filters.push(pb.filter("status={:status}", { status: status }));
  }
  if (timerange?.[0]) {
    filters.push(pb.filter("startedAt>={:since}", { since: timerange[0] }));
  }
  if (timerange?.[1]) {
    filters.push(pb.filter("startedAt<{:until}", { until: timerange[1] }));
  }

  const list = await pbco.getList<WorkflowRunModel>(page, perPage, {
    expand: expand ? ["workflowRef"].join(",") : void 0,
    fields: [..._commonFields, ..._expandFields].join(","),
    filter: filters.join(" && "),
    sort: sort,
    requestKey: null,
  });
  await enrichOutputs(list.items);
  return list;
};

export const get = async (id: string) => {
  const record = await pbco.getOne<WorkflowRunModel>(id, {
    expand: ["workflowRef"].join(","),
    fields: ["*", ..._expandFields].join(","),
    requestKey: null,
  });
  await enrichOutputs(record);
  return record;
};

export const remove = async (record: MaybeModelRecordWithId<WorkflowRunModel> | MaybeModelRecordWithId<WorkflowRunModel>[]) => {
  if (Array.isArray(record)) {
    const batch = pb.createBatch();
    for (const item of record) {
      batch.collection(COLLECTION_NAME_WORKFLOW_RUN).delete(item.id);
    }
    const res = await batch.send();
    return res.every((e) => e.status >= 200 && e.status < 400);
  } else {
    await pbco.delete(record.id!);
    return true;
  }
};

export const subscribe = async (id: string, cb: (e: RecordSubscription<WorkflowRunModel>) => void) => {
  return pbco.subscribe(id, cb);
};

export const unsubscribe = async (id: string) => {
  return pbco.unsubscribe(id);
};

const enrichOutputs = async (records: WorkflowRunModel | WorkflowRunModel[]) => {
  if (!Array.isArray(records)) {
    records = [records];
  }

  const runIds = Array.from(new Set(records.map((e) => e.id)));
  if (runIds.length === 0) {
    return;
  }

  const list = await pb.collection(COLLECTION_NAME_WORKFLOW_OUTPUT).getFullList({
    batch: 65535,
    fields: ["id", "runRef", "outputs"].join(","),
    filter: "(" + runIds.map((runId) => pb.filter("runRef={:runId}", { runId })).join(" || ") + ") && outputs!=null",
    sort: "created",
    requestKey: null,
  });

  for (const record of records) {
    const outputs = list
      .filter((e) => e.runRef === record.id)
      .map((e) => e.outputs)
      .flat();
    record.outputs = outputs;
  }
};
