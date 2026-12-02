import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert, Form, Input, Modal, Radio, Skeleton, Typography, theme } from "antd";

import { type MarketMirror, type MarketMirrorSettings, fetchOfficialMirror, saveOfficialMirror } from "@/api/pluginmarket";
import Tips from "@/components/Tips";
import { unwrapErrMsg } from "@/utils/error";

interface OfficialMarketMirrorModalProps {
  onClose: () => void;
  onSaved: () => void;
}

const mirrorSelection = (mirror: MarketMirror) => (mirror.mode === "preset" ? `preset:${mirror.preset}` : mirror.mode);

const OfficialMarketMirrorModal = ({ onClose, onSaved }: OfficialMarketMirrorModalProps) => {
  const { t } = useTranslation();
  const { token } = theme.useToken();
  const [settings, setSettings] = useState<MarketMirrorSettings>();
  const [selection, setSelection] = useState("default");
  const [baseUrl, setBaseUrl] = useState("");
  const [error, setError] = useState<string>();
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let pending = true;
    fetchOfficialMirror()
      .then((result) => {
        if (!pending) return;
        setSettings(result);
        const { mirror } = result;
        setSelection(mirrorSelection(mirror));
        if (mirror.mode === "custom") setBaseUrl(mirror.baseUrl);
      })
      .catch((reason: unknown) => {
        if (pending) setError(reason instanceof Error ? unwrapErrMsg(reason) : t("plugin.market.mirror.load_failed"));
      });
    return () => {
      pending = false;
    };
  }, [t]);

  const options: { label: string; mirror: MarketMirror; baseUrl?: string }[] = [
    { label: t("plugin.market.mirror.default"), mirror: { mode: "default" }, baseUrl: settings?.defaultBase },
    ...(settings?.presets ?? []).map(({ id, name, baseUrl }) => ({
      label: name,
      mirror: { mode: "preset", preset: id } satisfies MarketMirror,
      baseUrl,
    })),
    { label: t("plugin.market.mirror.github"), mirror: { mode: "github" }, baseUrl: "https://raw.githubusercontent.com/" },
    { label: t("plugin.market.mirror.custom"), mirror: { mode: "custom", baseUrl: baseUrl.trim() } },
  ];
  const selected = options.find(({ mirror }) => mirrorSelection(mirror) === selection);

  const submit = async () => {
    if (!selected) return;
    setSaving(true);
    setError(undefined);
    try {
      await saveOfficialMirror(selected.mirror);
      onSaved();
    } catch (reason) {
      setError(reason instanceof Error ? unwrapErrMsg(reason) : t("plugin.market.mirror.save_failed"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      width={560}
      title={t("plugin.market.mirror.title")}
      onCancel={onClose}
      onOk={() => void submit()}
      confirmLoading={saving}
      closable={!saving}
      mask={{ closable: !saving }}
      keyboard={!saving}
      cancelButtonProps={{ disabled: saving }}
      okButtonProps={{ disabled: !settings || !selected || (selected.mirror.mode === "custom" && !selected.mirror.baseUrl) }}
      okText={t("plugin.market.mirror.save")}
    >
      <Tips className="mb-4" message={t("plugin.market.mirror.help")} />
      {error && <Alert className="mb-3" type="error" showIcon title={error} />}
      {!settings && !error && <Skeleton active />}
      {settings && (
        <Form layout="vertical" disabled={saving}>
          {settings.error && <Alert className="mb-3" type="warning" showIcon title={settings.error} />}
          <Form.Item label={t("plugin.market.mirror.mode")} className="mb-3">
            <Radio.Group
              className="w-full"
              aria-label={t("plugin.market.mirror.mode")}
              value={selection}
              onChange={(event) => setSelection(event.target.value)}
            >
              <div className="grid w-full min-w-0 grid-cols-1 gap-2 sm:grid-cols-2">
                {options.map(({ label, mirror, baseUrl: optionBaseUrl }) => {
                  const value = mirrorSelection(mirror);
                  const checked = selection === value;
                  const description = mirror.mode === "custom" ? t("plugin.market.mirror.base") : optionBaseUrl;
                  return (
                    <Radio
                      key={value}
                      value={value}
                      aria-label={label}
                      classNames={{ root: "min-w-0 border border-solid p-3", icon: "mt-1", label: "min-w-0 flex-1" }}
                      styles={{
                        root: {
                          alignItems: "flex-start",
                          marginInlineEnd: 0,
                          borderColor: checked ? token.colorPrimary : token.colorBorderSecondary,
                          borderRadius: token.borderRadiusLG,
                          backgroundColor: checked ? token.colorPrimaryBg : undefined,
                        },
                      }}
                    >
                      <Typography.Text strong>{label}</Typography.Text>
                      {description && (
                        <Typography.Text type="secondary" className="mt-1 block truncate text-xs" title={description}>
                          {description}
                        </Typography.Text>
                      )}
                    </Radio>
                  );
                })}
              </div>
            </Radio.Group>
          </Form.Item>
          {selected?.mirror.mode === "custom" && (
            <Form.Item label={t("plugin.market.mirror.base")} htmlFor="official-mirror-url" className="mb-0">
              <Input
                id="official-mirror-url"
                value={baseUrl}
                onChange={(event) => setBaseUrl(event.target.value)}
                maxLength={1024}
                placeholder="https://cdn.example.com"
                allowClear
              />
            </Form.Item>
          )}
        </Form>
      )}
    </Modal>
  );
};

export default OfficialMarketMirrorModal;
