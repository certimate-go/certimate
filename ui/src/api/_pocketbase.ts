import PocketBase from "pocketbase";

import { getBasePath } from "@/utils/url";

let pb: PocketBase;
export const getPocketBase = () => {
  if (pb) return pb;
  pb = new PocketBase(getBasePath());
  pb.afterSend = (res, data) => {
    if ((res.status === 401 || res.status === 403) && pb.authStore?.isValid) {
      pb.authStore.clear();
      location.reload();
    }
    return data;
  };
  return pb;
};

export const COLLECTION_NAME_ADMIN = "_superusers";
export const COLLECTION_NAME_ACCESS = "access";
export const COLLECTION_NAME_ACMEACCOUNT = "acme_accounts";
export const COLLECTION_NAME_CERTIFICATE = "certificate";
export const COLLECTION_NAME_CERTIFICATE_SUMMARY = "certificate_summary";
export const COLLECTION_NAME_SETTINGS = "settings";
export const COLLECTION_NAME_WORKFLOW = "workflow";
export const COLLECTION_NAME_WORKFLOW_CERTIFICATE_EXPIRY = "workflow_certificate_expiry";
export const COLLECTION_NAME_WORKFLOW_OUTPUT_CERTIFICATE = "workflow_output_certificate";
export const COLLECTION_NAME_WORKFLOW_RUN = "workflow_run";
export const COLLECTION_NAME_WORKFLOW_OUTPUT = "workflow_output";
export const COLLECTION_NAME_WORKFLOW_LOG = "workflow_logs";
export const COLLECTION_NAME_WORKFLOW_TEMPLATE = "workflow_template";
