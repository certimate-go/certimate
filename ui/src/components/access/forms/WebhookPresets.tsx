import { useTranslation } from "react-i18next";
import { IconChevronDown } from "@tabler/icons-react";
import { Button, Dropdown, Form } from "antd";
import HTMLFragment from "@/components/HTMLFragment";
import { useFormNestedFieldsContext } from "./_context";
import { type WebhookUsage, webhookBody } from "./webhookBody";

export default function WebhookPresets({ usage }: { usage: WebhookUsage }) {
  const { t } = useTranslation();
  const formInst = Form.useFormInstance();
  const { parentNamePath } = useFormNestedFieldsContext();
  const handlePresetDataForDeploymentClick = () => {
    formInst.setFieldValue([parentNamePath, "method"], "POST");
    formInst.setFieldValue([parentNamePath, "headers"], "Content-Type: application/json");
    formInst.setFieldValue([parentNamePath, "data"], webhookBody("deployment"));
  };

  const handlePresetDataForNotificationClick = (key: string) => {
    switch (key) {
      case "bark":
        formInst.setFieldValue([parentNamePath, "url"], "https://api.day.app/push");
        formInst.setFieldValue([parentNamePath, "method"], "POST");
        formInst.setFieldValue([parentNamePath, "headers"], "Content-Type: application/json");
        formInst.setFieldValue(
          [parentNamePath, "data"],
          JSON.stringify(
            {
              title: "${CERTIMATE_NOTIFIER_SUBJECT}",
              body: "${CERTIMATE_NOTIFIER_MESSAGE}",
              device_key: "<your-bark-device-key>",
            },
            null,
            2
          )
        );
        break;

      case "boop":
        formInst.setFieldValue([parentNamePath, "url"], "https://<your-boop-server>/api/v1/events");
        formInst.setFieldValue([parentNamePath, "method"], "POST");
        formInst.setFieldValue([parentNamePath, "headers"], "Content-Type: application/json\r\nAuthorization: Bearer <your-boop-apikey>");
        formInst.setFieldValue(
          [parentNamePath, "data"],
          JSON.stringify(
            {
              title: "${CERTIMATE_NOTIFIER_SUBJECT}",
              body: "${CERTIMATE_NOTIFIER_MESSAGE}",
            },
            null,
            2
          )
        );
        break;

      case "gotify":
        formInst.setFieldValue([parentNamePath, "url"], "https://<your-gotify-server>/");
        formInst.setFieldValue([parentNamePath, "method"], "POST");
        formInst.setFieldValue([parentNamePath, "headers"], "Content-Type: application/json\r\nAuthorization: Bearer <your-gotify-token>");
        formInst.setFieldValue(
          [parentNamePath, "data"],
          JSON.stringify(
            {
              title: "${CERTIMATE_NOTIFIER_SUBJECT}",
              message: "${CERTIMATE_NOTIFIER_MESSAGE}",
              priority: 1,
            },
            null,
            2
          )
        );
        break;

      case "messagenest":
        formInst.setFieldValue([parentNamePath, "url"], "http://<your-messagenest-server>/api/v1/message/send");
        formInst.setFieldValue([parentNamePath, "method"], "POST");
        formInst.setFieldValue([parentNamePath, "headers"], "Content-Type: application/json");
        formInst.setFieldValue(
          [parentNamePath, "data"],
          JSON.stringify(
            {
              token: "<your-messagenest-token>",
              title: "${CERTIMATE_NOTIFIER_SUBJECT}",
              text: "${CERTIMATE_NOTIFIER_MESSAGE}",
            },
            null,
            2
          )
        );
        break;

      case "ntfy":
        formInst.setFieldValue([parentNamePath, "url"], "https://<your-ntfy-server>/");
        formInst.setFieldValue([parentNamePath, "method"], "POST");
        formInst.setFieldValue([parentNamePath, "headers"], "Content-Type: application/json");
        formInst.setFieldValue(
          [parentNamePath, "data"],
          JSON.stringify(
            {
              topic: "<your-ntfy-topic>",
              title: "${CERTIMATE_NOTIFIER_SUBJECT}",
              message: "${CERTIMATE_NOTIFIER_MESSAGE}",
              priority: 1,
            },
            null,
            2
          )
        );
        break;

      case "pushme":
        formInst.setFieldValue([parentNamePath, "url"], "https://push.i-i.me/");
        formInst.setFieldValue([parentNamePath, "method"], "POST");
        formInst.setFieldValue([parentNamePath, "headers"], "Content-Type: application/json");
        formInst.setFieldValue(
          [parentNamePath, "data"],
          JSON.stringify(
            {
              push_key: "<your-pushme-pushkey>",
              type: "text",
              title: "${CERTIMATE_NOTIFIER_SUBJECT}",
              content: "${CERTIMATE_NOTIFIER_MESSAGE}",
            },
            null,
            2
          )
        );
        break;

      case "pushover":
        formInst.setFieldValue([parentNamePath, "url"], "https://api.pushover.net/1/messages.json");
        formInst.setFieldValue([parentNamePath, "method"], "POST");
        formInst.setFieldValue([parentNamePath, "headers"], "Content-Type: application/json");
        formInst.setFieldValue(
          [parentNamePath, "data"],
          JSON.stringify(
            {
              token: "<your-pushover-token>",
              user: "<your-pushover-user>",
              title: "${CERTIMATE_NOTIFIER_SUBJECT}",
              message: "${CERTIMATE_NOTIFIER_MESSAGE}",
            },
            null,
            2
          )
        );
        break;

      case "pushplus":
        formInst.setFieldValue([parentNamePath, "url"], "https://www.pushplus.plus/send");
        formInst.setFieldValue([parentNamePath, "method"], "POST");
        formInst.setFieldValue([parentNamePath, "headers"], "Content-Type: application/json");
        formInst.setFieldValue(
          [parentNamePath, "data"],
          JSON.stringify(
            {
              token: "<your-pushplus-token>",
              title: "${CERTIMATE_NOTIFIER_SUBJECT}",
              content: "${CERTIMATE_NOTIFIER_MESSAGE}",
            },
            null,
            2
          )
        );
        break;

      case "serverchan3":
        formInst.setFieldValue([parentNamePath, "url"], "https://<your-serverchan-uid>.push.ft07.com/send/<your-serverchan-sendkey>.send");
        formInst.setFieldValue([parentNamePath, "method"], "POST");
        formInst.setFieldValue([parentNamePath, "headers"], "Content-Type: application/json");
        formInst.setFieldValue(
          [parentNamePath, "data"],
          JSON.stringify(
            {
              title: "${CERTIMATE_NOTIFIER_SUBJECT}",
              desp: "${CERTIMATE_NOTIFIER_MESSAGE}",
            },
            null,
            2
          )
        );
        break;

      case "serverchanturbo":
        formInst.setFieldValue([parentNamePath, "url"], "https://sctapi.ftqq.com/<your-serverchan-key>.send");
        formInst.setFieldValue([parentNamePath, "method"], "POST");
        formInst.setFieldValue([parentNamePath, "headers"], "Content-Type: application/json");
        formInst.setFieldValue(
          [parentNamePath, "data"],
          JSON.stringify(
            {
              title: "${CERTIMATE_NOTIFIER_SUBJECT}",
              desp: "${CERTIMATE_NOTIFIER_MESSAGE}",
            },
            null,
            2
          )
        );
        break;

      case "wxpush":
        formInst.setFieldValue([parentNamePath, "url"], "http://<your-wxpush-server>/wxsend");
        formInst.setFieldValue([parentNamePath, "method"], "POST");
        formInst.setFieldValue([parentNamePath, "headers"], "Content-Type: application/json\r\nAuthorization: <your-wxpush-token>");
        formInst.setFieldValue(
          [parentNamePath, "data"],
          JSON.stringify(
            {
              title: "${CERTIMATE_NOTIFIER_SUBJECT}",
              content: "${CERTIMATE_NOTIFIER_MESSAGE}",
            },
            null,
            2
          )
        );
        break;

      default:
        formInst.setFieldValue([parentNamePath, "method"], "POST");
        formInst.setFieldValue([parentNamePath, "headers"], "Content-Type: application/json");
        formInst.setFieldValue([parentNamePath, "data"], webhookBody("notification"));
        break;
    }
  };

  const keys =
    usage === "deployment"
      ? ["common"]
      : ["bark", "boop", "ntfy", "gotify", "serverchan3", "serverchanturbo", "pushover", "pushplus", "messagenest", "wxpush", "pushme", "common"];
  return (
    <Dropdown
      trigger={["click"]}
      menu={{
        items: keys.map((key) => ({
          key,
          label: <HTMLFragment>{t("access.form.webhook_preset_data." + key)}</HTMLFragment>,
          onClick: () => (usage === "deployment" ? handlePresetDataForDeploymentClick() : handlePresetDataForNotificationClick(key)),
        })),
      }}
    >
      <Button size="small" type="link">
        {t("access.form.webhook_preset_data")}
        <IconChevronDown size="1.25em" />
      </Button>
    </Dropdown>
  );
}
