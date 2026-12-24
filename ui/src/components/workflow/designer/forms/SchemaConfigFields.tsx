import { useTranslation } from "react-i18next";
import { IconBulb, IconChevronDown } from "@tabler/icons-react";
import { Button, Form, Popover, Space } from "antd";

import type { SchemaColumn } from "@/api/providerschema";
import HTMLFragment from "@/components/HTMLFragment";
import PresetScriptTemplatesPopselect from "@/components/preset/PresetScriptTemplatesPopselect";
import Fields, { type SchemaConfigFieldsProps } from "@/components/provider/schema/SchemaConfigFields";

import { useFormNestedFieldsContext } from "./_context";
import { initPresetScript } from "./scriptPresets";
import TemplateFormItem from "./TemplateFormItem";

function VariableTips({ message }: { message: string }) {
  return (
    <Popover content={<HTMLFragment>{message}</HTMLFragment>} mouseEnterDelay={1}>
      <Button size="small" type="link" icon={<IconBulb size="1.25em" />} />
    </Popover>
  );
}

function ScriptPresets({ column }: { column: SchemaColumn }) {
  const { name, options, target } = column;
  const { t } = useTranslation();
  const form = Form.useFormInstance();
  const { parentNamePath: root } = useFormNestedFieldsContext();
  return (
    <Space size={0}>
      {name === "postCommand" && <VariableTips message={t("workflow_node.deploy.form.shared_script_command.vartips")} />}
      <PresetScriptTemplatesPopselect
        options={(options ?? []).map(({ value, labelKey }) => ({ key: value, label: labelKey ? t(labelKey) : value }))}
        trigger={["click"]}
        onSelect={(key, template) => {
          const config = form.getFieldValue(root) ?? {};
          const command =
            template?.command ??
            initPresetScript(key as Parameters<typeof initPresetScript>[0], {
              certPath: config.filePathForCrt,
              keyPath: config.filePathForKey,
              certPathForServerOnly: config.filePathForCrtOnlyServer,
              certPathForIntermediaOnly: config.filePathForCrtOnlyIntermedia,
              pfxPassword: config.pfxPassword,
            });
          form.setFieldValue([root, name], command);
          if (!template && target) form.setFieldValue([root, target], key.startsWith("ps_") ? "powershell" : "sh");
        }}
      >
        <Button size="small" type="link">
          {t("preset.dropdown.script.button")}
          <IconChevronDown size="1.25em" />
        </Button>
      </PresetScriptTemplatesPopselect>
    </Space>
  );
}

export default function SchemaConfigFields({ envelope }: Pick<SchemaConfigFieldsProps, "envelope">) {
  const { t } = useTranslation();
  return (
    <Fields
      envelope={envelope}
      FieldItem={TemplateFormItem}
      widgets={{
        script: { actions: (col) => <ScriptPresets column={col} /> },
        jsonBody: { actions: () => envelope && <VariableTips message={t("workflow_node." + envelope.category + ".form.webhook_data.vartips")} /> },
      }}
    />
  );
}
