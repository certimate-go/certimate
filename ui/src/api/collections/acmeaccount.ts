import { type ACMEAccountModel } from "@/domain/acmeaccount";

import { COLLECTION_NAME_ACMEACCOUNT, getPocketBase } from "../_pocketbase";

const pb = getPocketBase();
const pbco = pb.collection(COLLECTION_NAME_ACMEACCOUNT);

const _commonFields = ["id", "ca", "email", "acmeDirUrl", "acmeAcctUrl", "created", "updated"];

export const list = async ({
  keyword,
  ca,
  sort = "-created",
  page = 1,
  perPage = 10,
}: {
  keyword?: string;
  ca?: string;
  sort?: string;
  page?: number;
  perPage?: number;
}) => {
  const filters: string[] = [];
  if (keyword) {
    filters.push(pb.filter("(id={:keyword} || email~{:keyword} || acmeAcctUrl={:keyword})", { keyword: keyword }));
  }
  if (ca) {
    filters.push(pb.filter("(ca={:ca})", { ca: ca }));
  }

  return await pbco.getList<ACMEAccountModel>(page, perPage, {
    fields: [..._commonFields].join(","),
    filter: filters.join(" && "),
    sort: sort,
    requestKey: null,
  });
};

export const get = async (id: string) => {
  return await pbco.getOne<ACMEAccountModel>(id, {
    fields: [..._commonFields].join(","),
    requestKey: null,
  });
};

export const remove = async (record: MaybeModelRecordWithId<ACMEAccountModel> | MaybeModelRecordWithId<ACMEAccountModel>[]) => {
  if (Array.isArray(record)) {
    const batch = pb.createBatch();
    for (const item of record) {
      batch.collection(COLLECTION_NAME_ACMEACCOUNT).delete(item.id);
    }
    const res = await batch.send();
    return res.every((e) => e.status >= 200 && e.status < 400);
  } else {
    await pbco.delete(record.id);
    return true;
  }
};
