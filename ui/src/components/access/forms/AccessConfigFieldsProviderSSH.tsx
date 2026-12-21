import { getI18n, useTranslation } from "react-i18next";
import { IconCircleArrowDown, IconCircleArrowUp, IconCircleMinus, IconCirclePlus } from "@tabler/icons-react";
import { Button, Collapse, Form, Input, InputNumber, Radio } from "antd";
import { createSchemaFieldRule } from "antd-zod";
import { z } from "zod";

import FileTextArea from "@/components/FileTextArea";
import HTMLFragment from "@/components/HTMLFragment";
import Show from "@/components/Show";
import { mergeCls } from "@/utils/css";
import { isHostname, isPortNumber } from "@/utils/validator";

import { useFormNestedFieldsContext } from "./_context";

const AUTH_METHOD_NONE = "none" as const;
const AUTH_METHOD_PASSWORD = "password" as const;
const AUTH_METHOD_KEY = "key" as const;

const HOST_KEY_CHECK_POLICY_NONE = "none" as const;
const HOST_KEY_CHECK_POLICY_STRICT = "strict" as const;
// const HOST_KEY_CHECK_POLICY_TOFU = "tofu" as const;

const AccessConfigFormFieldsProviderSSH = ({ disabled }: { disabled?: boolean }) => {
  const { i18n, t } = useTranslation();

  const { parentNamePath } = useFormNestedFieldsContext();
  const formSchema = z.object({
    [parentNamePath]: getSchema({ i18n }),
  });
  const formRule = createSchemaFieldRule(formSchema);
  const formInst = Form.useFormInstance();
  const initialValues = getInitialValues();

  const fieldAuthMethod = Form.useWatch<string>([parentNamePath, "authMethod"], formInst);
  const fieldHostKeyCheckPolicy = Form.useWatch<string>([parentNamePath, "hostKeyCheckPolicy"], formInst);
  const fieldJumpServers = Form.useWatch<z.infer<ReturnType<typeof getSchema>>["jumpServers"]>([parentNamePath, "jumpServers"], formInst);

  return (
    <>
      <div className="flex space-x-2">
        <div className="w-2/3">
          <Form.Item name={[parentNamePath, "host"]} initialValue={initialValues.host} label={t("access.form.ssh_host.label")} rules={[formRule]}>
            <Input placeholder={t("access.form.ssh_host.placeholder")} />
          </Form.Item>
        </div>
        <div className="w-1/3">
          <Form.Item name={[parentNamePath, "port"]} initialValue={initialValues.port} label={t("access.form.ssh_port.label")} rules={[formRule]}>
            <InputNumber style={{ width: "100%" }} min={1} max={65535} placeholder={t("access.form.ssh_port.placeholder")} />
          </Form.Item>
        </div>
      </div>

      <Form.Item
        name={[parentNamePath, "authMethod"]}
        initialValue={initialValues.authMethod}
        label={t("access.form.ssh_auth_method.label")}
        rules={[formRule]}
      >
        <Radio.Group block>
          <Radio.Button value={AUTH_METHOD_NONE}>{t("access.form.ssh_auth_method.option.none.label")}</Radio.Button>
          <Radio.Button value={AUTH_METHOD_PASSWORD}>{t("access.form.ssh_auth_method.option.password.label")}</Radio.Button>
          <Radio.Button value={AUTH_METHOD_KEY}>{t("access.form.ssh_auth_method.option.key.label")}</Radio.Button>
        </Radio.Group>
      </Form.Item>

      <Form.Item name={[parentNamePath, "username"]} initialValue={initialValues.username} label={t("access.form.ssh_username.label")} rules={[formRule]}>
        <Input autoComplete="new-password" placeholder={t("access.form.ssh_username.placeholder")} />
      </Form.Item>

      <Show when={fieldAuthMethod === AUTH_METHOD_PASSWORD}>
        <Form.Item name={[parentNamePath, "password"]} initialValue={initialValues.password} label={t("access.form.ssh_password.label")} rules={[formRule]}>
          <Input.Password autoComplete="new-password" placeholder={t("access.form.ssh_password.placeholder")} />
        </Form.Item>
      </Show>

      <Show when={fieldAuthMethod === AUTH_METHOD_KEY}>
        <Form.Item name={[parentNamePath, "key"]} initialValue={initialValues.key} label={t("access.form.ssh_key.label")} rules={[formRule]}>
          <FileTextArea autoSize={{ minRows: 1, maxRows: 5 }} placeholder={t("access.form.ssh_key.placeholder")} />
        </Form.Item>

        <Form.Item
          name={[parentNamePath, "keyPassphrase"]}
          initialValue={initialValues.keyPassphrase}
          label={t("access.form.ssh_key_passphrase.label")}
          rules={[formRule]}
        >
          <Input.Password allowClear autoComplete="new-password" placeholder={t("access.form.ssh_key_passphrase.placeholder")} />
        </Form.Item>

        <Form.Item
          name={[parentNamePath, "keyCertificate"]}
          initialValue={initialValues.keyCertificate}
          label={t("access.form.ssh_key_certificate.label")}
          rules={[formRule]}
        >
          <FileTextArea allowClear autoSize={{ minRows: 1, maxRows: 5 }} placeholder={t("access.form.ssh_key_certificate.placeholder")} />
        </Form.Item>
      </Show>

      <Form.Item
        name={[parentNamePath, "hostKeyCheckPolicy"]}
        initialValue={initialValues.hostKeyCheckPolicy}
        label={t("access.form.ssh_host_key_check_policy.label")}
        rules={[formRule]}
      >
        <Radio.Group block>
          <Radio.Button value={HOST_KEY_CHECK_POLICY_NONE}>{t("access.form.ssh_host_key_check_policy.option.none.label")}</Radio.Button>
          <Radio.Button value={HOST_KEY_CHECK_POLICY_STRICT}>{t("access.form.ssh_host_key_check_policy.option.strict.label")}</Radio.Button>
        </Radio.Group>
      </Form.Item>

      <Show when={fieldHostKeyCheckPolicy === HOST_KEY_CHECK_POLICY_STRICT}>
        <Form.Item
          name={[parentNamePath, "hostKey"]}
          initialValue={initialValues.hostKey}
          label={t("access.form.ssh_host_key.label")}
          tooltip={{
            styles: {
              container: { minWidth: 320 },
            },
            title: <HTMLFragment>{t("access.form.ssh_host_key.tooltip")}</HTMLFragment>,
          }}
          rules={[formRule]}
        >
          <FileTextArea autoSize={{ minRows: 1, maxRows: 3 }} placeholder={t("access.form.ssh_host_key.placeholder")} />
        </Form.Item>
      </Show>

      <Form.Item label={t("access.form.ssh_jump_servers.label")}>
        <Form.List name={[parentNamePath, "jumpServers"]}>
          {(fields, { add, remove, move }) => (
            <div className="flex flex-col gap-2">
              <Collapse
                className={mergeCls({ hidden: !fields.length })}
                items={fields?.map(({ key, name: index }) => {
                  const subfieldHost = fieldJumpServers?.[index]?.host;
                  const subfieldPort = fieldJumpServers?.[index]?.port;
                  const subfieldAuthMethod = fieldJumpServers?.[index]?.authMethod;
                  const subfieldHostKeyCheckPolicy = fieldJumpServers?.[index]?.hostKeyCheckPolicy;

                  const subfieldHostAndPort =
                    !!subfieldHost && !!subfieldPort
                      ? `${subfieldHost}:${subfieldPort}`
                      : subfieldHost
                        ? subfieldHost
                        : subfieldPort
                          ? `:${subfieldPort}`
                          : "unknown";

                  return {
                    key: key,
                    forceRender: true,
                    label: (
                      <span className="select-none">
                        [{t("access.form.ssh_jump_servers.item.label")} {index + 1}] {subfieldHostAndPort}
                      </span>
                    ),
                    extra: !disabled && (
                      <div className="flex items-center justify-end">
                        <Button
                          icon={<IconCircleArrowUp size="1.25em" />}
                          color="default"
                          disabled={index === 0}
                          size="small"
                          type="text"
                          onClick={(e) => {
                            move(index, index - 1);
                            e.stopPropagation();
                          }}
                        />
                        <Button
                          icon={<IconCircleArrowDown size="1.25em" />}
                          color="default"
                          disabled={index === fields.length - 1}
                          size="small"
                          type="text"
                          onClick={(e) => {
                            move(index, index + 1);
                            e.stopPropagation();
                          }}
                        />
                        <Button
                          icon={<IconCircleMinus size="1.25em" />}
                          color="default"
                          size="small"
                          type="text"
                          onClick={(e) => {
                            remove(index);
                            e.stopPropagation();
                          }}
                        />
                      </div>
                    ),
                    children: (
                      <>
                        <div className="flex space-x-2">
                          <div className="w-2/3">
                            <Form.Item name={[index, "host"]} label={t("access.form.ssh_host.label")} shouldUpdate rules={[formRule]}>
                              <Input placeholder={t("access.form.ssh_host.placeholder")} />
                            </Form.Item>
                          </div>
                          <div className="w-1/3">
                            <Form.Item name={[index, "port"]} label={t("access.form.ssh_port.label")} shouldUpdate rules={[formRule]}>
                              <InputNumber style={{ width: "100%" }} placeholder={t("access.form.ssh_port.placeholder")} min={1} max={65535} />
                            </Form.Item>
                          </div>
                        </div>

                        <Form.Item name={[index, "authMethod"]} label={t("access.form.ssh_auth_method.label")} shouldUpdate rules={[formRule]}>
                          <Radio.Group
                            options={[AUTH_METHOD_NONE, AUTH_METHOD_PASSWORD, AUTH_METHOD_KEY].map((s) => ({
                              label: t(`access.form.ssh_auth_method.option.${s}.label`),
                              value: s,
                            }))}
                          />
                        </Form.Item>

                        <Form.Item name={[index, "username"]} label={t("access.form.ssh_username.label")} shouldUpdate rules={[formRule]}>
                          <Input autoComplete="new-password" placeholder={t("access.form.ssh_username.placeholder")} />
                        </Form.Item>

                        <Form.Item
                          name={[index, "password"]}
                          hidden={subfieldAuthMethod !== AUTH_METHOD_PASSWORD}
                          label={t("access.form.ssh_password.label")}
                          shouldUpdate
                          rules={[formRule]}
                        >
                          <Input.Password allowClear autoComplete="new-password" placeholder={t("access.form.ssh_password.placeholder")} />
                        </Form.Item>

                        <Form.Item
                          name={[index, "key"]}
                          hidden={subfieldAuthMethod !== AUTH_METHOD_KEY}
                          label={t("access.form.ssh_key.label")}
                          shouldUpdate
                          rules={[formRule]}
                        >
                          <FileTextArea allowClear autoSize={{ minRows: 1, maxRows: 5 }} placeholder={t("access.form.ssh_key.placeholder")} />
                        </Form.Item>

                        <Form.Item
                          name={[index, "keyPassphrase"]}
                          hidden={subfieldAuthMethod !== AUTH_METHOD_KEY}
                          label={t("access.form.ssh_key_passphrase.label")}
                          shouldUpdate
                          rules={[formRule]}
                        >
                          <Input.Password allowClear autoComplete="new-password" placeholder={t("access.form.ssh_key_passphrase.placeholder")} />
                        </Form.Item>

                        <Form.Item
                          name={[index, "keyCertificate"]}
                          hidden={subfieldAuthMethod !== AUTH_METHOD_KEY}
                          label={t("access.form.ssh_key_certificate.label")}
                          shouldUpdate
                          rules={[formRule]}
                        >
                          <FileTextArea allowClear autoSize={{ minRows: 1, maxRows: 5 }} placeholder={t("access.form.ssh_key_certificate.placeholder")} />
                        </Form.Item>

                        <Form.Item
                          name={[index, "hostKeyCheckPolicy"]}
                          label={t("access.form.ssh_host_key_check_policy.label")}
                          shouldUpdate
                          rules={[formRule]}
                        >
                          <Radio.Group
                            options={[HOST_KEY_CHECK_POLICY_NONE, HOST_KEY_CHECK_POLICY_STRICT].map((s) => ({
                              label: t(`access.form.ssh_host_key_check_policy.option.${s}.label`),
                              value: s,
                            }))}
                          />
                        </Form.Item>

                        <Form.Item
                          name={[index, "hostKey"]}
                          hidden={subfieldHostKeyCheckPolicy !== HOST_KEY_CHECK_POLICY_STRICT}
                          label={t("access.form.ssh_host_key.label")}
                          tooltip={{
                            styles: {
                              container: { minWidth: 320 },
                            },
                            title: <HTMLFragment>{t("access.form.ssh_host_key.tooltip")}</HTMLFragment>,
                          }}
                          shouldUpdate
                          rules={[formRule]}
                        >
                          <FileTextArea allowClear autoSize={{ minRows: 1, maxRows: 3 }} placeholder={t("access.form.ssh_host_key.placeholder")} />
                        </Form.Item>
                      </>
                    ),
                  };
                })}
              />
              <Button className="w-full" type="dashed" icon={<IconCirclePlus size="1.25em" />} onClick={() => add(getInitialValues())}>
                {t("access.form.ssh_jump_servers.add.button")}
              </Button>
            </div>
          )}
        </Form.List>
        <Form.Item name={[parentNamePath, "jumpServers"]} noStyle rules={[formRule]} />
      </Form.Item>
    </>
  );
};

const getInitialValues = (): Nullish<z.infer<ReturnType<typeof getSchema>>> => {
  return {
    host: "127.0.0.1",
    port: 22,
    authMethod: AUTH_METHOD_PASSWORD,
    username: "root",
    hostKeyCheckPolicy: HOST_KEY_CHECK_POLICY_NONE, // TODO: v0.5.x 时默认值改为 "strict"
  };
};

const getSchema = ({ i18n = getI18n() }: { i18n: ReturnType<typeof getI18n> }) => {
  const { t } = i18n;

  const baseSchema = z
    .object({
      host: z.string().refine((v) => isHostname(v), t("common.errmsg.host_invalid")),
      port: z.coerce.number().refine((v) => isPortNumber(v), t("common.errmsg.port_invalid")),
      authMethod: z.enum([AUTH_METHOD_NONE, AUTH_METHOD_PASSWORD, AUTH_METHOD_KEY]),
      username: z.string().nonempty(),
      password: z.string().nullish(),
      key: z.string().max(20480).nullish(),
      keyPassphrase: z.string().nullish(),
      keyCertificate: z.string().max(20480).nullish(),
      hostKeyCheckPolicy: z.enum([HOST_KEY_CHECK_POLICY_NONE, HOST_KEY_CHECK_POLICY_STRICT]),
      hostKey: z.string().nullish(),
    })
    .superRefine((values, ctx) => {
      switch (values.authMethod) {
        case AUTH_METHOD_PASSWORD:
          {
            const scPassword = z.string().nonempty();
            const spPassword = scPassword.safeParse(values.password);
            if (!spPassword.success) {
              ctx.addIssue({
                code: "custom",
                message: z.treeifyError(spPassword.error).errors.join(),
                path: ["password"],
              });
            }
          }
          break;

        case AUTH_METHOD_KEY:
          {
            const scKey = z.string().nonempty();
            const spKey = scKey.safeParse(values.key);
            if (!spKey.success) {
              ctx.addIssue({
                code: "custom",
                message: z.treeifyError(spKey.error).errors.join(),
                path: ["key"],
              });
            }

            const scKeyCertificate = z
              .string()
              .max(20480)
              .nullish()
              .refine((v) => {
                if (!v) return true;
                return v.includes("-cert-v01@openssh.com");
              }, t("access.form.ssh_key_certificate.errmsg.invalid"));
            const spKeyCertificate = scKeyCertificate.safeParse(values.keyCertificate);
            if (!spKeyCertificate.success) {
              ctx.addIssue({
                code: "custom",
                message: z.treeifyError(spKeyCertificate.error).errors.join(),
                path: ["keyCertificate"],
              });
            }
          }
          break;
      }

      switch (values.hostKeyCheckPolicy) {
        case HOST_KEY_CHECK_POLICY_STRICT:
          {
            const scHostKey = z
              .string()
              .nonempty()
              .regex(/^(?:ssh-|ecdsa-|sk-)[\w.@+-]+[ \t]+[A-Za-z0-9+/]+={0,2}(?:[ \t]+.*)?$/, t("access.form.ssh_host_key.errmsg.invalid"));
            const spHostKey = scHostKey.safeParse(values.hostKey);
            if (!spHostKey.success) {
              ctx.addIssue({
                code: "custom",
                message: z.treeifyError(spHostKey.error).errors.join(),
                path: ["hostKey"],
              });
            }
          }
          break;
      }
    });

  return baseSchema.safeExtend({
    jumpServers: z
      .array(baseSchema, t("access.form.ssh_jump_servers.errmsg.invalid"))
      .nullish()
      .refine((v) => {
        if (!v) return true;
        return v.every((item) => baseSchema.safeParse(item).success);
      }, t("access.form.ssh_jump_servers.errmsg.invalid")),
  });
};

const _default = Object.assign(AccessConfigFormFieldsProviderSSH, {
  getInitialValues,
  getSchema,
});

export default _default;
