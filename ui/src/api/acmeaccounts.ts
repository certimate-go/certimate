import {
  type ACMEAccountModel,
  type DNSPersistPreparePayload,
  type DNSPersistRecord,
  dnsPersistCheckSchema,
  dnsPersistPreparationSchema,
} from "@/domain/acmeaccount";

import { get as httpGet, post as httpPost } from "./_api";

export const create = (payload: { ca: string; acmeDirUrl?: string; email?: string; privateKey: string }) => {
  type RespData = ACMEAccountModel;

  return httpPost<RespData>({
    url: "/api/acme-accounts",
    body: payload,
  });
};

export const exportKey = (accountId: string) => {
  type RespData = {
    privateKey: string;
  };

  return httpGet<RespData>({
    url: `/api/acme-accounts/${encodeURIComponent(accountId)}/key`,
  });
};

export const rotateKey = (accountId: string) => {
  type RespData = ACMEAccountModel & {
    privateKey: string;
  };

  return httpPost<RespData>({
    url: `/api/acme-accounts/${encodeURIComponent(accountId)}/key/rotate`,
  });
};

export const prepareDNSPersist = async (payload: DNSPersistPreparePayload) => {
  const response = await httpPost<unknown>({ url: "/api/acme-accounts/dns-persist/prepare", body: payload });
  return { ...response, data: dnsPersistPreparationSchema.parse(response.data) };
};

export const checkDNSPersist = async (payload: { records: DNSPersistRecord[]; nameservers?: string[] }) => {
  const response = await httpPost<unknown>({ url: "/api/acme-accounts/dns-persist/check", body: payload });
  return { ...response, data: dnsPersistCheckSchema.parse(response.data) };
};
