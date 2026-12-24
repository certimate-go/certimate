export type WebhookUsage = "deployment" | "notification" | "none";
export const webhookBody = (usage: WebhookUsage) =>
  JSON.stringify(
    usage === "deployment"
      ? {
          name: "${CERTIMATE_DEPLOYER_COMMONNAME}",
          cert: "${CERTIMATE_DEPLOYER_CERTIFICATE}",
          privkey: "${CERTIMATE_DEPLOYER_PRIVATEKEY}",
        }
      : usage === "notification"
        ? {
            subject: "${CERTIMATE_NOTIFIER_SUBJECT}",
            message: "${CERTIMATE_NOTIFIER_MESSAGE}",
          }
        : {},
    null,
    2
  );
