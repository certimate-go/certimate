import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { IconCheck, IconLink, IconServer } from "@tabler/icons-react";
import { Alert, Card, Form, Input, Modal, Skeleton } from "antd";

import { type MarketMirror, type MarketMirrorSettings, fetchOfficialMirror, saveOfficialMirror } from "@/api/pluginmarket";
import Tips from "@/components/Tips";
import { mergeCls } from "@/utils/css";
import { unwrapErrMsg } from "@/utils/error";

interface OfficialMarketMirrorModalProps {
  onClose: () => void;
  onSaved: () => void;
}

const mirrorSelection = (mirror: MarketMirror) => (mirror.mode === "preset" ? `preset:${mirror.preset}` : mirror.mode);

const OfficialMarketMirrorModal = ({ onClose, onSaved }: OfficialMarketMirrorModalProps) => {
  const { t } = useTranslation();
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
      {error && <Alert className="mb-3" type="error" title={error} />}
      {!settings && !error && <Skeleton active />}
      {settings && (
        <Form layout="vertical" disabled={saving}>
          {settings.error && <Alert className="mb-3" type="warning" title={settings.error} />}
          <Form.Item label={t("plugin.market.mirror.mode")} className="mb-3">
            <div role="radiogroup" aria-label={t("plugin.market.mirror.mode")} className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {options.map(({ label, mirror, baseUrl: optionBaseUrl }) => {
                const value = mirrorSelection(mirror);
                const checked = selection === value;
                const isCustom = mirror.mode === "custom";
                return (
                  <Card
                    key={value}
                    role="radio"
                    aria-label={label}
                    aria-checked={checked}
                    tabIndex={checked ? 0 : -1}
                    hoverable={!saving}
                    className={mergeCls("relative overflow-hidden", { "border-primary": checked, "pointer-events-none opacity-60": saving })}
                    styles={{ body: { padding: "12px 14px" } }}
                    onClick={() => {
                      if (!saving) setSelection(value);
                    }}
                    onKeyDown={(event) => {
                      if (saving) return;
                      if (event.key === " " || event.key === "Enter") {
                        event.preventDefault();
                        setSelection(value);
                      }
                    }}
                  >
                    <div className="relative z-1 flex items-start gap-3">
                      <div className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-md bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-300">
                        {isCustom ? <IconLink size={16} /> : <IconServer size={16} />}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-medium">{label}</span>
                          {checked && <IconCheck size={16} className="shrink-0 text-primary" aria-hidden />}
                        </div>
                        {optionBaseUrl && !isCustom && <div className="mt-1 truncate text-xs text-gray-500">{optionBaseUrl}</div>}
                        {isCustom && <div className="mt-1 text-xs text-gray-500">{t("plugin.market.mirror.base")}</div>}
                      </div>
                    </div>
                    {checked && <div className="pointer-events-none absolute inset-0 bg-primary opacity-10" />}
                  </Card>
                );
              })}
            </div>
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
