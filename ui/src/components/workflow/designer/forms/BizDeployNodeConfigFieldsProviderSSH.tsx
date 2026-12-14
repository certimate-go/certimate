import { getI18n, useTranslation } from "react-i18next";
import { IconBulb, IconChevronDown, IconDice6 } from "@tabler/icons-react";
import { Button, Divider, Form, Input, Popover, Select, Space, Switch, Tooltip } from "antd";
import { createSchemaFieldRule } from "antd-zod";
import { z } from "zod";

import CodeTextArea from "@/components/CodeTextArea";
import PresetScriptTemplatesPopselect from "@/components/preset/PresetScriptTemplatesPopselect";
import Show from "@/components/Show";
import { CERTIFICATE_FORMATS } from "@/domain/certificate";

import { useFormNestedFieldsContext } from "./_context";
import {
  initPresetScript as _initPresetScript,
  useSharedFormFieldsAndHandlers as _useSharedFormFieldsAndHandlers,
} from "./BizDeployNodeConfigFieldsProviderLocal";

const FORMAT_PEM = CERTIFICATE_FORMATS.PEM;
const FORMAT_PFX = CERTIFICATE_FORMATS.PFX;
const FORMAT_JKS = CERTIFICATE_FORMATS.JKS;

export const initPresetScript = (
  key: Parameters<typeof _initPresetScript>[0] | "sh_replace_synologydsm_ssl" | "sh_replace_fnos_ssl" | "sh_replace_qnap_ssl",
  params?: Parameters<typeof _initPresetScript>[1]
) => {
  switch (key) {
    case "sh_replace_synologydsm_ssl":
      return `# *** 需要 root 权限 ***
# 注意仅支持替换证书，需本身已开启过一次 HTTPS
# 脚本参考 https://github.com/catchdave/ssl-certs/blob/main/replace_synology_ssl_certs.sh
set -u

# 请将以下变量替换为实际值
tmpFullchainPath="\${CERTIMATE_DEPLOYER_CMDVAR_CERTIFICATE_PATH}" # 证书文件路径（与表单中保持一致）
tmpCertPath="\${CERTIMATE_DEPLOYER_CMDVAR_CERTIFICATE_SERVER_PATH}" # 服务器证书文件路径（与表单中保持一致）
tmpKeyPath="\${CERTIMATE_DEPLOYER_CMDVAR_PRIVATEKEY_PATH}" # 私钥文件路径（与表单中保持一致）

DEBUG=1
error_exit() { echo "[ERROR] $1"; exit 1; }
warn() { echo "[WARN] $1"; }
info() { echo "[INFO] $1"; }
debug() { [[ "\${DEBUG}" ]] && echo "[DEBUG] $1"; }

certs_src_dir="/usr/syno/etc/certificate/system/default"
target_cert_dirs=(
  "/usr/syno/etc/certificate/system/FQDN"
  "/usr/local/etc/certificate/ScsiTarget/pkg-scsi-plugin-server/"
  "/usr/local/etc/certificate/SynologyDrive/SynologyDrive/"
  "/usr/local/etc/certificate/WebDAVServer/webdav/"
  "/usr/local/etc/certificate/ActiveBackup/ActiveBackup/"
  "/usr/syno/etc/certificate/smbftpd/ftpd/")

# 获取证书目录
default_dir_name=$(</usr/syno/etc/certificate/_archive/DEFAULT)
if [[ -n "$default_dir_name" ]]; then
  target_cert_dirs+=("/usr/syno/etc/certificate/_archive/\${default_dir_name}")
  debug "Default cert directory found: '/usr/syno/etc/certificate/_archive/\${default_dir_name}'"
else
  warn "No default directory found. Probably unusual? Check: 'cat /usr/syno/etc/certificate/_archive/DEFAULT'"
fi

# 获取反向代理证书目录
for proxy in /usr/syno/etc/certificate/ReverseProxy/*/; do
  debug "Found proxy dir: \${proxy}"
  target_cert_dirs+=("\${proxy}")
done

[[ "\${DEBUG}" ]] && set -x

# 复制文件
cp -rf "$tmpFullchainPath" "\${certs_src_dir}/fullchain.pem" || error_exit "Halting because of error moving fullchain file"
cp -rf "$tmpCertPath" "\${certs_src_dir}/cert.pem" || error_exit "Halting because of error moving cert file"
cp -rf "$tmpKeyPath" "\${certs_src_dir}/privkey.pem" || error_exit "Halting because of error moving privkey file"
chown root:root "\${certs_src_dir}/"{privkey,fullchain,cert}.pem || error_exit "Halting because of error chowning files"
info "Certs moved from /tmp & chowned."

# 替换证书
for target_dir in "\${target_cert_dirs[@]}"; do
  if [[ ! -d "$target_dir" ]]; then
    debug "Target cert directory '$target_dir' not found, skipping..."
    continue
  fi
  info "Copying certificates to '$target_dir'"
  # 保留目标目录中已有文件的属主/属组/权限位：
  # 这些目录的属组由 DSM 按套件的运行用户设置（如 ActiveBackup、SynologyDrive），
  # 在此强制 chown root:root 会使套件无法读取 privkey.pem，导致 TLS 握手失败
  # （例如 Active Backup for Business 报 "Convert to ssl channel failed: -2"）。
  for name in privkey fullchain cert; do
    src="\${certs_src_dir}/\${name}.pem"
    dst="$target_dir/\${name}.pem"
    if [[ -f "$dst" ]]; then
      owner=$(stat -c '%U:%G' "$dst" 2>/dev/null)
      mode=$(stat -c '%a' "$dst" 2>/dev/null)
      if cp "$src" "$dst" 2>/dev/null; then
        [[ -n "$owner" ]] && chown "$owner" "$dst" 2>/dev/null
        [[ -n "$mode" ]] && chmod "$mode" "$dst" 2>/dev/null
      else
        warn "Error copying $src to $dst"
      fi
    elif cp "$src" "$dst" 2>/dev/null; then
      # 文件不存在（如该套件尚未启用过 HTTPS）：按 DSM 惯例以 root:root 400 创建
      chmod 400 "$dst" 2>/dev/null
    else
      warn "Error creating $dst"
    fi
  done
done

# 重启服务
info "Rebooting all the things..."
/usr/syno/bin/synosystemctl restart nmbd
/usr/syno/bin/synosystemctl restart avahi
/usr/syno/bin/synosystemctl restart ldap-server
/usr/syno/bin/synopkg is_onoff ScsiTarget 1>/dev/null && /usr/syno/bin/synopkg restart ScsiTarget
/usr/syno/bin/synopkg is_onoff SynologyDrive 1>/dev/null && /usr/syno/bin/synopkg restart SynologyDrive
/usr/syno/bin/synopkg is_onoff WebDAVServer 1>/dev/null && /usr/syno/bin/synopkg restart WebDAVServer
/usr/syno/bin/synopkg is_onoff ActiveBackup 1>/dev/null && /usr/syno/bin/synopkg restart ActiveBackup
if ! /usr/syno/bin/synow3tool --gen-all && sudo /usr/syno/bin/synosystemctl restart nginx; then
  warn "nginx failed to restart"
fi

info "Completed"
      `.trim();

    case "sh_replace_fnos_ssl":
      return `# 需要 root 权限运行！
# 仅替换证书，需已开启过一次 HTTPS
# 参考 https://github.com/lfgyx/fnos_certificate_update/blob/main/src/update_cert.sh
set -u

tmpFullchainPath="\${CERTIMATE_DEPLOYER_CMDVAR_CERTIFICATE_PATH}" # 证书文件路径（与表单一致）
tmpCertPath="\${CERTIMATE_DEPLOYER_CMDVAR_CERTIFICATE_SERVER_PATH}" # 服务器证书路径（与表单一致）
tmpKeyPath="\${CERTIMATE_DEPLOYER_CMDVAR_PRIVATEKEY_PATH}" # 私钥路径（与表单一致）
[ -f "$tmpFullchainPath" ] || { echo "[ERROR] 找不到证书文件 $tmpFullchainPath"; exit 1; }
[ -f "$tmpKeyPath" ] || { echo "[ERROR] 找不到私钥文件 $tmpKeyPath"; exit 1; }

# 目标证书路径：留空自动探测；多张证书时手工填写，路径见 /usr/trim/etc/network_cert_all.conf
fnCertPath=""
fnKeyPath=""
fnFullchainPath=""

if [ -z "$fnCertPath" ] || [ -z "$fnKeyPath" ]; then
  certConf="/usr/trim/etc/network_gateway_cert.conf"
  if [ ! -f "$certConf" ]; then
    echo "[ERROR] 找不到 $certConf，请先在飞牛面板启用一次 HTTPS"
    exit 1
  fi
  certEntries=$(tr '}' '\\n' < "$certConf" | grep '"cert":"')
  certCount=$(printf '%s\\n' "$certEntries" | grep -vc '"fallback"')
  if [ "$certCount" -ne 1 ]; then
    echo "[ERROR] 有 $certCount 张证书，请手工指定 fnCertPath 和 fnKeyPath"
    exit 1
  fi
  certEntry=$(printf '%s\\n' "$certEntries" | grep -v '"fallback"')
  [ -n "$fnCertPath" ] || fnCertPath=$(printf '%s' "$certEntry" | sed -n 's/.*"cert":"\\([^"]*\\)".*/\\1/p')
  [ -n "$fnKeyPath" ] || fnKeyPath=$(printf '%s' "$certEntry" | sed -n 's/.*"key":"\\([^"]*\\)".*/\\1/p')
fi
[ -n "$fnCertPath" ] && [ -n "$fnKeyPath" ] || { echo "[ERROR] 无法解析目标证书路径，请手工填写 fnCertPath 和 fnKeyPath"; exit 1; }
[ -n "$fnFullchainPath" ] || fnFullchainPath="$(dirname "$fnCertPath")/fullchain.crt"

echo "[INFO] 目标证书: $fnCertPath"

# 证书与私钥不匹配就别往下走
if [ -f "$tmpCertPath" ]; then
  if [ "$(openssl x509 -in "$tmpCertPath" -noout -pubkey)" != "$(openssl pkey -in "$tmpKeyPath" -pubout)" ]; then
    echo "[ERROR] 证书与私钥不匹配"
    exit 1
  fi
fi

# nginx 原样下发 .crt，写入完整链，只写叶子会断链
cp -f "$tmpFullchainPath" "$fnCertPath"
cp -f "$tmpFullchainPath" "$fnFullchainPath"
cp -f "$tmpKeyPath" "$fnKeyPath"
chown root:www-data "$fnCertPath" "$fnFullchainPath" "$fnKeyPath"
chmod 644 "$fnCertPath"
chmod 644 "$fnFullchainPath"
chmod 640 "$fnKeyPath"

# 库里的 domain 不带 * 前缀，按证书路径匹配
NEW_EFFECT_DATE=$(openssl x509 -startdate -noout -in "$fnCertPath" | sed "s/^.*=\\(.*\\)$/\\1/")
NEW_EFFECT_TIMESTAMP=$(date -d "$NEW_EFFECT_DATE" +%s%3N)
NEW_EXPIRY_DATE=$(openssl x509 -enddate -noout -in "$fnCertPath" | sed "s/^.*=\\(.*\\)$/\\1/")
NEW_EXPIRY_TIMESTAMP=$(date -d "$NEW_EXPIRY_DATE" +%s%3N)
psql -U postgres -d trim_connect -c "UPDATE cert SET valid_from=$NEW_EFFECT_TIMESTAMP, valid_to=$NEW_EXPIRY_TIMESTAMP WHERE certificate='$fnCertPath'"

systemctl restart webdav.service
systemctl restart smbftpd.service
systemctl restart trim_nginx.service
      `.trim();

    case "sh_replace_qnap_ssl":
      return `# *** 需要 root 权限 ***
# 注意仅支持替换证书，需本身已开启过一次 HTTPS
set -u

# 请将以下变量替换为实际值
tmpFullchainPath="\${CERTIMATE_DEPLOYER_CMDVAR_CERTIFICATE_PATH}" # 证书文件路径（与表单中保持一致）
tmpKeyPath="\${CERTIMATE_DEPLOYER_CMDVAR_PRIVATEKEY_PATH}" # 私钥文件路径（与表单中保持一致）

# 复制文件
cp -rf "$tmpFullchainPath" /etc/stunnel/backup.cert
cp -rf "$tmpKeyPath" /etc/stunnel/backup.key
cat /etc/stunnel/backup.key > /etc/stunnel/stunnel.pem
cat /etc/stunnel/backup.cert >> /etc/stunnel/stunnel.pem
chmod 600 /etc/stunnel/backup.cert
chmod 600 /etc/stunnel/backup.key
chmod 600 /etc/stunnel/stunnel.pem

# 重启服务
/etc/init.d/stunnel.sh restart
/etc/init.d/reverse_proxy.sh reload
      `.trim();
  }

  return _initPresetScript(key as Parameters<typeof _initPresetScript>[0], params);
};

const BizDeployNodeConfigFieldsProviderSSH = () => {
  const { i18n, t } = useTranslation();

  const { parentNamePath } = useFormNestedFieldsContext();
  const formSchema = z.object({
    [parentNamePath]: getSchema({ i18n }),
  });
  const formRule = createSchemaFieldRule(formSchema);
  const formInst = Form.useFormInstance();
  const initialValues = getInitialValues();

  const {
    fieldFormat: fieldFileFormat,
    handleChangeFormat: handleFileFormatSelect,
    handleRandomPfxPassword: handleRandomPfxPasswordClick,
    handleRandomJksAlias: handleRandomJksAliasClick,
    handleRandomJksKeypass: handleRandomJksKeypassClick,
    handleRandomJksStorepass: handleRandomJksStorepassClick,
  } = _useSharedFormFieldsAndHandlers(formInst, {});

  const handlePresetPreScriptClick = (key: string) => {
    switch (key) {
      case "sh_backup_files":
      case "ps_backup_files":
        {
          const presetScriptParams = {
            certPath: formInst.getFieldValue([parentNamePath, "filePathForCrt"]),
            keyPath: formInst.getFieldValue([parentNamePath, "filePathForKey"]),
          };
          formInst.setFieldValue([parentNamePath, "preCommand"], initPresetScript(key, presetScriptParams));
        }
        break;
    }
  };

  const handlePresetPostScriptClick = (key: string) => {
    switch (key) {
      case "sh_reload_nginx":
        {
          formInst.setFieldValue([parentNamePath, "postCommand"], initPresetScript(key));
        }
        break;

      case "sh_replace_synologydsm_ssl":
      case "sh_replace_fnos_ssl":
      case "sh_replace_qnap_ssl":
        {
          const presetScriptParams = {
            certPath: formInst.getFieldValue([parentNamePath, "filePathForCrt"]),
            certPathForServerOnly: formInst.getFieldValue([parentNamePath, "filePathForCrtOnlyServer"]),
            certPathForIntermediaOnly: formInst.getFieldValue([parentNamePath, "filePathForCrtOnlyIntermedia"]),
            keyPath: formInst.getFieldValue([parentNamePath, "filePathForKey"]),
          };
          formInst.setFieldValue([parentNamePath, "postCommand"], initPresetScript(key, presetScriptParams));
        }
        break;

      case "ps_binding_iis":
      case "ps_binding_netsh":
      case "ps_binding_rdp":
        {
          const presetScriptParams = {
            certPath: formInst.getFieldValue([parentNamePath, "filePathForCrt"]),
            pfxPassword: formInst.getFieldValue([parentNamePath, "pfxPassword"]),
          };
          formInst.setFieldValue([parentNamePath, "postCommand"], initPresetScript(key, presetScriptParams));
        }
        break;
    }
  };

  return (
    <>
      <Form.Item
        name={[parentNamePath, "useSCP"]}
        initialValue={initialValues.useSCP}
        label={t("workflow_node.deploy.form.ssh_use_scp.label")}
        rules={[formRule]}
        tooltip={<span dangerouslySetInnerHTML={{ __html: t("workflow_node.deploy.form.ssh_use_scp.tooltip") }}></span>}
      >
        <Switch />
      </Form.Item>

      <Form.Item
        name={[parentNamePath, "fileFormat"]}
        initialValue={initialValues.fileFormat}
        label={t("workflow_node.deploy.form.shared_file_format.label")}
        rules={[formRule]}
      >
        <Select
          options={[FORMAT_PEM, FORMAT_PFX, FORMAT_JKS].map((s) => ({
            label: t(`workflow_node.deploy.form.shared_file_format.option.${s.toLowerCase()}.label`),
            value: s,
          }))}
          placeholder={t("workflow_node.deploy.form.shared_file_format.placeholder")}
          onSelect={handleFileFormatSelect}
        />
      </Form.Item>

      <Show when={fieldFileFormat === FORMAT_PEM}>
        <Form.Item
          name={[parentNamePath, "filePathForKey"]}
          initialValue={initialValues.filePathForKey}
          label={t("workflow_node.deploy.form.shared_file_path_for_key.label")}
          extra={t("workflow_node.deploy.form.shared_file_path_for_key.help")}
          rules={[formRule]}
        >
          <Input placeholder={t("workflow_node.deploy.form.shared_file_path_for_key.placeholder")} />
        </Form.Item>
      </Show>

      <Form.Item
        name={[parentNamePath, "filePathForCrt"]}
        initialValue={initialValues.filePathForCrt}
        label={t(`workflow_node.deploy.form.shared_file_path_for_crt.label`)}
        extra={t("workflow_node.deploy.form.shared_file_path_for_crt.help")}
        rules={[formRule]}
      >
        <Input placeholder={t(`workflow_node.deploy.form.shared_file_path_for_crt.placeholder`)} />
      </Form.Item>

      <Show when={fieldFileFormat === FORMAT_PEM}>
        <Form.Item
          name={[parentNamePath, "filePathForCrtOnlyServer"]}
          initialValue={initialValues.filePathForCrtOnlyServer}
          label={t("workflow_node.deploy.form.shared_file_path_for_servercrt.label")}
          extra={t("workflow_node.deploy.form.shared_file_path_for_servercrt.help")}
          rules={[formRule]}
        >
          <Input allowClear placeholder={t("workflow_node.deploy.form.shared_file_path_for_servercrt.placeholder")} />
        </Form.Item>

        <Form.Item
          name={[parentNamePath, "filePathForCrtOnlyIntermedia"]}
          initialValue={initialValues.filePathForCrtOnlyIntermedia}
          label={t("workflow_node.deploy.form.shared_file_path_for_intermediacrt.label")}
          extra={t("workflow_node.deploy.form.shared_file_path_for_intermediacrt.help")}
          rules={[formRule]}
        >
          <Input allowClear placeholder={t("workflow_node.deploy.form.shared_file_path_for_intermediacrt.placeholder")} />
        </Form.Item>
      </Show>

      <Show when={fieldFileFormat === FORMAT_PFX}>
        <Form.Item label={t("workflow_node.deploy.form.shared_pfx_password.label")}>
          <Space.Compact className="w-full">
            <Form.Item name={[parentNamePath, "pfxPassword"]} initialValue={initialValues.pfxPassword} rules={[formRule]} noStyle>
              <Input placeholder={t("workflow_node.deploy.form.shared_pfx_password.placeholder")} />
            </Form.Item>
            <Tooltip title={t("common.text.random_roll")}>
              <Button className="px-2" onClick={handleRandomPfxPasswordClick}>
                <IconDice6 size="1.25em" />
              </Button>
            </Tooltip>
          </Space.Compact>
        </Form.Item>

        <Form.Item
          name={[parentNamePath, "pfxEncoder"]}
          initialValue={initialValues.pfxEncoder}
          label={t("workflow_node.deploy.form.shared_pfx_encoder.label")}
          rules={[formRule]}
        >
          <Select
            options={["LegacyRC2", "LegacyDES", "Modern2023", "Modern2026"].map((s) => ({
              label: t(`workflow_node.deploy.form.shared_pfx_encoder.option.${s.toLowerCase()}.label`),
              value: s,
            }))}
            placeholder={t("workflow_node.deploy.form.shared_pfx_encoder.placeholder")}
          />
        </Form.Item>
      </Show>

      <Show when={fieldFileFormat === FORMAT_JKS}>
        <Form.Item
          label={t("workflow_node.deploy.form.shared_jks_alias.label")}
          tooltip={<span dangerouslySetInnerHTML={{ __html: t("workflow_node.deploy.form.shared_jks_alias.tooltip") }}></span>}
        >
          <Space.Compact className="w-full">
            <Form.Item name={[parentNamePath, "jksAlias"]} initialValue={initialValues.jksAlias} rules={[formRule]} noStyle>
              <Input placeholder={t("workflow_node.deploy.form.shared_jks_alias.placeholder")} />
            </Form.Item>
            <Tooltip title={t("common.text.random_roll")}>
              <Button className="px-2" onClick={handleRandomJksAliasClick}>
                <IconDice6 size="1.25em" />
              </Button>
            </Tooltip>
          </Space.Compact>
        </Form.Item>

        <Form.Item
          label={t("workflow_node.deploy.form.shared_jks_keypass.label")}
          tooltip={<span dangerouslySetInnerHTML={{ __html: t("workflow_node.deploy.form.shared_jks_keypass.tooltip") }}></span>}
        >
          <Space.Compact className="w-full">
            <Form.Item name={[parentNamePath, "jksKeypass"]} initialValue={initialValues.jksKeypass} rules={[formRule]} noStyle>
              <Input placeholder={t("workflow_node.deploy.form.shared_jks_keypass.placeholder")} />
            </Form.Item>
            <Tooltip title={t("common.text.random_roll")}>
              <Button className="px-2" onClick={handleRandomJksKeypassClick}>
                <IconDice6 size="1.25em" />
              </Button>
            </Tooltip>
          </Space.Compact>
        </Form.Item>

        <Form.Item
          label={t("workflow_node.deploy.form.shared_jks_storepass.label")}
          tooltip={<span dangerouslySetInnerHTML={{ __html: t("workflow_node.deploy.form.shared_jks_storepass.tooltip") }}></span>}
        >
          <Space.Compact className="w-full">
            <Form.Item name={[parentNamePath, "jksStorepass"]} initialValue={initialValues.jksStorepass} rules={[formRule]} noStyle>
              <Input placeholder={t("workflow_node.deploy.form.shared_jks_storepass.placeholder")} />
            </Form.Item>
            <Tooltip title={t("common.text.random_roll")}>
              <Button className="px-2" onClick={handleRandomJksStorepassClick}>
                <IconDice6 size="1.25em" />
              </Button>
            </Tooltip>
          </Space.Compact>
        </Form.Item>
      </Show>

      <Form.Item label={t("workflow_node.deploy.form.ssh_pre_command.label")}>
        <div className="absolute -top-1.5 right-0 -translate-y-full">
          <PresetScriptTemplatesPopselect
            options={["sh_backup_files", "ps_backup_files"].map((key) => ({
              key,
              label: t(`workflow_node.deploy.form.ssh_preset_scripts.${key}`),
            }))}
            trigger={["click"]}
            onSelect={(key, template) => {
              if (template) {
                formInst.setFieldValue([parentNamePath, "preCommand"], template.command);
              } else {
                handlePresetPreScriptClick(key);
              }
            }}
          >
            <Button size="small" type="link">
              {t("preset.dropdown.script.button")}
              <IconChevronDown size="1.25em" />
            </Button>
          </PresetScriptTemplatesPopselect>
        </div>
        <Form.Item name={[parentNamePath, "preCommand"]} initialValue={initialValues.preCommand} noStyle rules={[formRule]}>
          <CodeTextArea
            style={{
              height: "auto",
              minHeight: "64px",
              maxHeight: "256px",
            }}
            language={["shell", "powershell"]}
            placeholder={t("workflow_node.deploy.form.ssh_pre_command.placeholder")}
          />
        </Form.Item>
      </Form.Item>

      <Form.Item label={t("workflow_node.deploy.form.ssh_post_command.label")}>
        <div className="absolute -top-1.5 right-0 -translate-y-full">
          <Space align="center" separator={<Divider orientation="vertical" />} size={0}>
            <Popover content={<div dangerouslySetInnerHTML={{ __html: t("workflow_node.deploy.form.shared_script_command.vartips") }} />} mouseEnterDelay={1}>
              <Button color="default" size="small" variant="link">
                <IconBulb size="1.25em" />
              </Button>
            </Popover>
            <PresetScriptTemplatesPopselect
              options={[
                "sh_reload_nginx",
                "sh_replace_synologydsm_ssl",
                "sh_replace_fnos_ssl",
                "sh_replace_qnap_ssl",
                "ps_binding_iis",
                "ps_binding_netsh",
                "ps_binding_rdp",
              ].map((key) => ({
                key,
                label: t(`workflow_node.deploy.form.ssh_preset_scripts.${key}`),
              }))}
              trigger={["click"]}
              onSelect={(key, template) => {
                if (template) {
                  formInst.setFieldValue([parentNamePath, "postCommand"], template.command);
                } else {
                  handlePresetPostScriptClick(key);
                }
              }}
            >
              <Button size="small" type="link">
                {t("preset.dropdown.script.button")}
                <IconChevronDown size="1.25em" />
              </Button>
            </PresetScriptTemplatesPopselect>
          </Space>
        </div>
        <Form.Item name={[parentNamePath, "postCommand"]} initialValue={initialValues.postCommand} noStyle rules={[formRule]}>
          <CodeTextArea
            style={{
              height: "auto",
              minHeight: "64px",
              maxHeight: "256px",
            }}
            language={["shell", "powershell"]}
            placeholder={t("workflow_node.deploy.form.ssh_post_command.placeholder")}
          />
        </Form.Item>
      </Form.Item>

      <Form.Item
        name={[parentNamePath, "useREPL"]}
        initialValue={initialValues.useREPL}
        label={t("workflow_node.deploy.form.ssh_use_repl.label")}
        rules={[formRule]}
        tooltip={<span dangerouslySetInnerHTML={{ __html: t("workflow_node.deploy.form.ssh_use_repl.tooltip") }}></span>}
      >
        <Switch />
      </Form.Item>
    </>
  );
};

const getInitialValues = (): Nullish<z.infer<ReturnType<typeof getSchema>>> => {
  return {
    fileFormat: FORMAT_PEM,
    filePathForKey: "/etc/ssl/certimate/cert.key",
    filePathForCrt: "/etc/ssl/certimate/cert.crt",
  };
};

const getSchema = ({ i18n = getI18n() }: { i18n?: ReturnType<typeof getI18n> }) => {
  const { t: _ } = i18n;

  return z
    .object({
      useSCP: z.boolean().nullish(),
      fileFormat: z.enum([FORMAT_PEM, FORMAT_PFX, FORMAT_JKS]),
      filePathForKey: z.string().max(256).nullish(),
      filePathForCrt: z.string().max(256).nullish(),
      filePathForCrtOnlyServer: z.string().max(256).nullish(),
      filePathForCrtOnlyIntermedia: z.string().max(256).nullish(),
      pfxPassword: z.string().nullish(),
      pfxEncoder: z.string().nullish(),
      jksAlias: z.string().nullish(),
      jksKeypass: z.string().nullish(),
      jksStorepass: z.string().nullish(),
      preCommand: z.string().max(20480).nullish(),
      postCommand: z.string().max(20480).nullish(),
      useREPL: z.boolean().nullish(),
    })
    .superRefine((values, ctx) => {
      switch (values.fileFormat) {
        case FORMAT_PFX:
          {
            const scPfxPassword = z.string().nonempty();
            const spPfxPassword = scPfxPassword.safeParse(values.pfxPassword);
            if (!spPfxPassword.success) {
              ctx.addIssue({
                code: "custom",
                message: z.treeifyError(spPfxPassword.error).errors.join(),
                path: ["pfxPassword"],
              });
            }
          }
          break;

        case FORMAT_JKS:
          {
            const scJksAlias = z.string().nonempty();
            const spJksAlias = scJksAlias.safeParse(values.jksAlias);
            if (!spJksAlias.success) {
              ctx.addIssue({
                code: "custom",
                message: z.treeifyError(spJksAlias.error).errors.join(),
                path: ["jksAlias"],
              });
            }

            const scJksKeypass = z.string().nonempty();
            const spJksKeypass = scJksKeypass.safeParse(values.jksKeypass);
            if (!spJksKeypass.success) {
              ctx.addIssue({
                code: "custom",
                message: z.treeifyError(spJksKeypass.error).errors.join(),
                path: ["jksKeypass"],
              });
            }

            const scJksStorepass = z.string().nonempty();
            const spJksStorepass = scJksStorepass.safeParse(values.jksStorepass);
            if (!spJksStorepass.success) {
              ctx.addIssue({
                code: "custom",
                message: z.treeifyError(spJksStorepass.error).errors.join(),
                path: ["jksStorepass"],
              });
            }
          }
          break;
      }
    });
};

const _default = Object.assign(BizDeployNodeConfigFieldsProviderSSH, {
  getInitialValues,
  getSchema,
});

export default _default;
