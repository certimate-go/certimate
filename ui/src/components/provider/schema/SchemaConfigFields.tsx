import { type ComponentType, type ReactNode, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { IconArrowDown, IconArrowUp, IconCirclePlus, IconDice6, IconTrash } from "@tabler/icons-react";
import { Alert, Button, Collapse, Form, type FormItemProps, Space, Spin, Tooltip } from "antd";

import type { ProviderSchemaEnvelope, SchemaColumn } from "@/api/providerschema";
import { useFormNestedFieldsContext } from "@/components/_shared/formNestedFieldsContext";
import HTMLFragment from "@/components/HTMLFragment";
import Tips from "@/components/Tips";

import { randomString } from "@/utils/random";
import { renderControl } from "./renderControl";
import { deriveFieldsSchema, matchCondition } from "./schemaValidation";
import { isColumnVisible } from "./schemaValueTypes";

type ItemProps = FormItemProps & { parameterField?: FormItemProps["name"] };
export interface SchemaConfigFieldsProps {
  envelope: ProviderSchemaEnvelope | null | undefined;
  FieldItem?: ComponentType<ItemProps>;
  widgets?: Record<string, { hidden?: boolean; initialValue?: unknown; actions?: (column: SchemaColumn) => ReactNode; guide?: ReactNode }>;
}

const PlainItem = ({ parameterField: _, ...props }: ItemProps) => <Form.Item {...props} />;

export default function SchemaConfigFields({ envelope, ...props }: SchemaConfigFieldsProps) {
  const { t } = useTranslation();
  if (envelope === undefined) return <Spin />;
  if (!envelope) return <Alert type="error" title={t("common.text.nodata_failed")} />;
  return <SchemaForm key={envelope.category + "/" + envelope.provider} {...props} envelope={envelope} />;
}

function fieldRule(schema: ReturnType<typeof deriveFieldsSchema>, read: () => unknown, name: string) {
  return {
    validator: async () => {
      const result = schema.safeParse(read() ?? {});
      if (!result.success) {
        const issue = result.error.issues.find((entry) => !entry.path.length || entry.path[0] === name);
        if (issue) throw new Error(issue.message);
      }
    },
  };
}

function SchemaForm({ envelope, FieldItem = PlainItem, widgets }: SchemaConfigFieldsProps & { envelope: ProviderSchemaEnvelope }) {
  const { t } = useTranslation();
  const { parentNamePath: root } = useFormNestedFieldsContext();
  const form = Form.useFormInstance();
  const config = Form.useWatch<Record<string, unknown> | undefined>(root, { form, preserve: true });
  const getValue = (key: string) => (config ?? form.getFieldValue(root))?.[key];
  const { columns, noticeKey, noticeHtml } = envelope.schema;
  const formSchema = useMemo(() => deriveFieldsSchema(columns), [columns]);
  return (
    <>
      {noticeKey && (
        <Form.Item>
          <Tips>{noticeHtml ? <HTMLFragment>{t(noticeKey)}</HTMLFragment> : t(noticeKey)}</Tips>
        </Form.Item>
      )}
      {columns.map((col) => {
        const widget = col.widget ? widgets?.[col.widget] : undefined;
        if (widget?.hidden || !isColumnVisible(col, getValue)) return null;
        const name = [root, col.name];
        const label = col.labelKey ? t(col.labelKey) : col.name;
        if (col.valueType === "list") return <ListField key={col.name} column={col} label={label} values={getValue(col.name)} />;
        const presentation = {
          label,
          tooltip: renderTooltip(col, t),
          extra: (col.extraWhen ?? []).every((c) => matchCondition(c, getValue(c.field))) ? renderExtra(col, t) : undefined,
        };
        const binding = {
          name,
          initialValue: form.getFieldValue(name) === undefined ? (widget?.initialValue ?? col.default) : undefined,
          rules: [fieldRule(formSchema, () => form.getFieldValue(root), col.name)],
        };
        const input = renderControl(col, t, {
          onSelect: (format) => {
            if (col.widget !== "certificateFormat" || !col.target) return;
            const path = [root, col.target],
              value = form.getFieldValue(path);
            if (typeof value !== "string") return;
            const next = format === "PEM" ? value.replace(/\.(pfx|jks)$/i, ".crt") : value.replace(/\.(pem|crt|pfx|jks)$/i, "." + format.toLowerCase());
            if (next !== value) form.setFieldValue(path, next);
          },
          onBlur: () => {
            const value = form.getFieldValue(name);
            if (typeof value !== "string" || !value) return;
            if (col.widget === "httpHeaders") form.setFieldValue(name, value.trim().replace(/\r?\n/g, "\r\n"));
            if (col.widget === "jsonBody" || col.widget === "webhookBody") {
              try {
                form.setFieldValue(name, JSON.stringify(JSON.parse(value), null, 2));
              } catch {
                /* Validation displays the error without discarding the input. */
              }
            }
          },
        });
        const random = col.widget === "randomAlias" || col.widget === "randomPassword";
        if (!widget?.actions && !random)
          return (
            <FieldItem key={col.name} {...presentation} {...binding}>
              {input}
            </FieldItem>
          );
        const field = (
          <Form.Item {...binding} noStyle>
            {input}
          </Form.Item>
        );
        return (
          <FieldItem key={col.name} parameterField={name} {...presentation}>
            {widget?.actions && <div className="absolute -top-1.5 right-0 -translate-y-full">{widget.actions(col)}</div>}
            {random ? (
              <Space.Compact className="w-full">
                {field}
                <Tooltip title={t("common.text.random_roll")}>
                  <Button
                    className="px-2"
                    onClick={() => form.setFieldValue(name, col.widget === "randomAlias" ? "certimate_" + Math.random().toFixed(6).slice(-6) : randomString())}
                  >
                    <IconDice6 size="1.25em" />
                  </Button>
                </Tooltip>
              </Space.Compact>
            ) : (
              field
            )}
            {widget?.guide}
          </FieldItem>
        );
      })}
    </>
  );
}

function ListField({ column, label, values }: { column: SchemaColumn; label: string; values: unknown }) {
  const { t } = useTranslation();
  const { parentNamePath: root } = useFormNestedFieldsContext();
  const form = Form.useFormInstance();
  const schema = useMemo(() => deriveFieldsSchema(column.items ?? []), [column.items]);
  const items = column.items ?? [];
  const prefix = column.labelKey?.replace(/\.label$/, "");
  const defaults = Object.fromEntries(items.filter((item) => item.default !== undefined).map((item) => [item.name, item.default]));
  return (
    <Form.Item label={label}>
      <Form.List name={[root, column.name]}>
        {(fields, { add, remove, move }) => (
          <Space orientation="vertical" className="w-full">
            {fields.map(({ key, name: index }) => {
              const read = () => form.getFieldValue([root, column.name, index]);
              const row = (Array.isArray(values) ? values[index] : undefined) ?? read() ?? {};
              return (
                <Collapse
                  key={key}
                  defaultActiveKey={["item"]}
                  items={[
                    {
                      key: "item",
                      forceRender: true,
                      label: (
                        <>
                          {t(prefix + ".item.label")} {index + 1} {row.host && [row.host, row.port].filter(Boolean).join(":")}
                        </>
                      ),
                      extra: (
                        <Space size={0} onClick={(e) => e.stopPropagation()}>
                          <Button
                            type="text"
                            disabled={index === 0 ? true : undefined}
                            onClick={() => move(index, index - 1)}
                            icon={<IconArrowUp size="1em" />}
                          />
                          <Button
                            type="text"
                            disabled={index === fields.length - 1 ? true : undefined}
                            onClick={() => move(index, index + 1)}
                            icon={<IconArrowDown size="1em" />}
                          />
                          <Button type="text" danger onClick={() => remove(index)} icon={<IconTrash size="1em" />} />
                        </Space>
                      ),
                      children: items
                        .filter((item) => isColumnVisible(item, (k) => row[k]))
                        .map((item) => (
                          <Form.Item
                            key={item.name}
                            label={item.labelKey ? t(item.labelKey) : item.name}
                            tooltip={renderTooltip(item, t)}
                            extra={renderExtra(item, t)}
                            name={[index, item.name]}
                            rules={[fieldRule(schema, read, item.name)]}
                          >
                            {renderControl(item, t)}
                          </Form.Item>
                        )),
                    },
                  ]}
                />
              );
            })}
            <Button className="w-full" type="dashed" icon={<IconCirclePlus size="1.25em" />} onClick={() => add({ ...defaults })}>
              {t(prefix + ".add.button")}
            </Button>
          </Space>
        )}
      </Form.List>
    </Form.Item>
  );
}
const renderTooltip = (col: SchemaColumn, t: (key: string) => string): ReactNode => {
  if (!col.tooltipKey) return undefined;
  return col.tooltipHtml ? <HTMLFragment>{t(col.tooltipKey)}</HTMLFragment> : t(col.tooltipKey);
};

const renderExtra = (col: SchemaColumn, t: (key: string) => string): ReactNode => {
  if (!col.extraKey) return undefined;
  return col.extraHtml ? <HTMLFragment>{t(col.extraKey)}</HTMLFragment> : t(col.extraKey);
};
