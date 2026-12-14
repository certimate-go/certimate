import { cluster } from "radash";
import { z } from "zod";

import { COLLECTION_NAME_WORKFLOW_CERTIFICATE_EXPIRY, getPocketBase } from "../_pocketbase";

const pb = getPocketBase();
const pbco = pb.collection(COLLECTION_NAME_WORKFLOW_CERTIFICATE_EXPIRY);

const certificateExpirySchema = z.object({
  certificateId: z.string(),
  nodeId: z.string(),
  nodeName: z.string(),
  subjectName: z.string(),
  subjectAltNames: z.string(),
  validityNotAfter: z.iso.datetime({ offset: true }),
  isRevoked: z.boolean(),
});

const workflowCertificateExpiryRecordSchema = z.object({
  id: z.string(),
  certificates: z.array(certificateExpirySchema),
});

export type WorkflowCertificateExpiry = z.infer<typeof certificateExpirySchema>;

export const getWorkflowCertificateExpirations = async (workflowIds: string[]) => {
  const pages = await Promise.all(
    cluster(workflowIds, 100).map((ids) =>
      pbco.getList(1, ids.length, {
        fields: "id,certificates",
        filter: ids.map((id) => pb.filter("id = {:id}", { id })).join(" || "),
        requestKey: null,
        skipTotal: true,
      })
    )
  );
  const records = workflowCertificateExpiryRecordSchema.array().parse(pages.flatMap((page) => page.items));
  return Object.fromEntries(records.map(({ id, certificates }) => [id, certificates]));
};
