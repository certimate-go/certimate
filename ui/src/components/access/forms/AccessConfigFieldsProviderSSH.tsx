import { getI18n, useTranslation } from "react-i18next";
import { IconCircleArrowDown, IconCircleArrowUp, IconCircleMinus, IconCirclePlus } from "@tabler/icons-react";
import { Button, Collapse, Form, Input, InputNumber, Radio } from "antd";
import { createSchemaFieldRule } from "antd-zod";
import { z } from "zod";

import FileTextInput from "@/components/FileTextInput";
import Show from "@/components/Show";
import { mergeCls } from "@/utils/css";
import { isHostname, isPortNumber } from "@/utils/validator";

import { useFormNestedFieldsContext } from "./_context";

const AUTH_METHOD_NONE = "none" as const;
const AUTH_METHOD_PASSWORD = "password" as const;
const AUTH_METHOD_KEY = "key" as const;
const OPENSSH_PUBLIC_KEY = /^(?:ssh-|ecdsa-|sk-)[\w.@+-]+[ \t]+[A-Za-z0-9+/]+={0,2}(?:[ \t]+.*)?$/;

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
  const fieldJumpServers = Form.useWatch<z.infer<ReturnType<typeof getSchema>>["jumpServers"]>([parentNamePath, "jumpServers"], formInst);
  const fieldVerification = Form.useWatch<string>([parentNamePath, "hostKeyVerification"], formInst);

  const renderHostFields = (index?: number) => {
    const prefix = index == null ? parentNamePath : index;
    const path = index == null ? [parentNamePath] : [parentNamePath, "jumpServers", index];
    const verification = index == null ? fieldVerification : fieldJumpServers?.[index]?.hostKeyVerification;
    const resetHostKey = () => {
      formInst.setFieldValue([...path, "hostPublicKey"], "");
    };

    return (
      <>
        <div className="flex space-x-2">
          <div className="w-2/3">
            <Form.Item
              name={[prefix, "host"]}
              initialValue={index == null ? initialValues.host : undefined}
              label={t("access.form.ssh_host.label")}
              rules={[formRule]}
            >
              <Input onChange={resetHostKey} placeholder={t("access.form.ssh_host.placeholder")} />
            </Form.Item>
          </div>
          <div className="w-1/3">
            <Form.Item
              name={[prefix, "port"]}
              initialValue={index == null ? initialValues.port : undefined}
              label={t("access.form.ssh_port.label")}
              rules={[formRule]}
            >
              <InputNumber onChange={resetHostKey} style={{ width: "100%" }} min={1} max={65535} placeholder={t("access.form.ssh_port.placeholder")} />
            </Form.Item>
          </div>
        </div>
        <Form.Item
          name={[prefix, "hostKeyVerification"]}
          initialValue={index == null ? initialValues.hostKeyVerification : undefined}
          label={t("access.form.ssh_host_key_verification.label")}
          extra={verification === "none" && t("access.form.ssh_host_key_verification.warning")}
          rules={[formRule]}
        >
          <Radio.Group onChange={resetHostKey}>
            <Radio value="strict">{t("access.form.ssh_host_key_verification.strict")}</Radio>
            <Radio value="none">{t("access.form.ssh_host_key_verification.none")}</Radio>
          </Radio.Group>
        </Form.Item>
        <Form.Item
          name={[prefix, "hostPublicKey"]}
          label={t("access.form.ssh_host_public_key.label")}
          extra={
            <>
              {t("access.form.ssh_host_public_key.help")} <code>cat /etc/ssh/ssh_host_ed25519_key.pub</code>
            </>
          }
          hidden={verification === "none"}
          rules={[formRule]}
        >
          <Input.TextArea autoSize={{ minRows: 1, maxRows: 5 }} placeholder="ssh-ed25519 AAAA…" autoComplete="off" />
        </Form.Item>
      </>
    );
  };

  return (
    <>
      {renderHostFields()}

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
          <FileTextInput autoSize={{ minRows: 1, maxRows: 5 }} placeholder={t("access.form.ssh_key.placeholder")} />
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
          <FileTextInput allowClear autoSize={{ minRows: 1, maxRows: 5 }} placeholder={t("access.form.ssh_key_certificate.placeholder")} />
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
                        {renderHostFields(index)}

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
                          <FileTextInput allowClear autoSize={{ minRows: 1, maxRows: 5 }} placeholder={t("access.form.ssh_key.placeholder")} />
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
                          tooltip={<span dangerouslySetInnerHTML={{ __html: t("access.form.ssh_key_certificate.tooltip") }}></span>}
                          shouldUpdate
                          rules={[formRule]}
                        >
                          <FileTextInput allowClear autoSize={{ minRows: 1, maxRows: 5 }} placeholder={t("access.form.ssh_key_certificate.placeholder")} />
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
    hostKeyVerification: "strict",
    authMethod: AUTH_METHOD_PASSWORD,
    username: "root",
  };
};

const normalizeConfig = (config: Record<string, unknown>) => {
  const normalizeServer = ({ hostKeyFingerprint, ...server }: Record<string, unknown>) => {
    if (!server.hostKeyVerification || server.hostKeyVerification === "tofu") {
      server.hostKeyVerification = server.hostPublicKey || hostKeyFingerprint ? "strict" : "none";
    }
    return server;
  };

  const result = normalizeServer(config);
  if (Array.isArray(result.jumpServers)) {
    result.jumpServers = result.jumpServers.map(normalizeServer);
  }
  return result;
};

const getSchema = ({ i18n = getI18n() }: { i18n: ReturnType<typeof getI18n> }) => {
  const { t } = i18n;

  const baseSchema = z
    .object({
      host: z.string().refine((v) => isHostname(v), t("common.errmsg.host_invalid")),
      port: z.coerce.number().refine((v) => isPortNumber(v), t("common.errmsg.port_invalid")),
      hostKeyVerification: z.enum(["strict", "none"]),
      hostPublicKey: z.string().trim().nullish(),
      authMethod: z.enum([AUTH_METHOD_NONE, AUTH_METHOD_PASSWORD, AUTH_METHOD_KEY]),
      username: z.string().nonempty(),
      password: z.string().nullish(),
      key: z.string().max(20480).nullish(),
      keyPassphrase: z.string().nullish(),
      keyCertificate: z.string().max(20480).nullish(),
    })
    .superRefine((values, ctx) => {
      if (values.hostKeyVerification === "strict" && !OPENSSH_PUBLIC_KEY.test(values.hostPublicKey ?? "")) {
        ctx.addIssue({
          code: "custom",
          message: t("access.form.ssh_host_public_key.invalid"),
          path: ["hostPublicKey"],
        });
      }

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
  normalizeConfig,
});

export default _default;
