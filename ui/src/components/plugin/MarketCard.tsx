import { useTranslation } from "react-i18next";
import { IconDots, IconDownload, IconKey, IconPuzzle, IconRefresh, IconTrash } from "@tabler/icons-react";
import { Button, Card, Dropdown, type MenuProps, Progress, Tag, Tooltip, Typography, theme } from "antd";

import { type InstallJobStatus, type MarketEntry, isTerminalState } from "@/api/pluginmarket";
import OfficialBadge from "./OfficialBadge";
import OfficialMarketIcon from "./OfficialMarketIcon";

const statusTags: Record<Exclude<MarketEntry["status"], "installed" | "not_installed">, { label: string; color: string }> = {
  update_available: { label: "plugin.market.status.update_available", color: "processing" },
  installed_manual: { label: "plugin.market.status.installed_manual", color: "default" },
  unsupported_platform: { label: "plugin.market.status.unsupported_platform", color: "default" },
  ownership_conflict: { label: "plugin.market.status.ownership_conflict", color: "warning" },
};

const jobStageLabelKey = (state: InstallJobStatus["state"]): string => {
  switch (state) {
    case "queued":
      return "plugin.market.job.queued";
    case "downloading":
      return "plugin.market.job.downloading";
    case "verifying":
      return "plugin.market.job.verifying";
    case "extracting":
      return "plugin.market.job.extracting";
    case "reloading":
      return "plugin.market.job.reloading";
    default:
      return "plugin.market.job.installing";
  }
};

const formatBytes = (n: number): string => {
  if (!n || n <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  let value = n;
  let i = 0;
  while (value >= 1024 && i < units.length - 1) {
    value /= 1024;
    i++;
  }
  const digits = value >= 100 || i === 0 ? 0 : 1;
  return `${value.toFixed(digits)} ${units[i]}`;
};

interface MarketCardProps {
  entry: MarketEntry;
  job?: InstallJobStatus;
  pollingError?: string;
  speed?: number;
  busy: boolean;
  onRetry: () => void;
  onInstall: () => void;
  onUpdate: () => void;
  onDelete: () => void;
}

const MarketCard = ({ entry, job, pollingError, speed, busy, onRetry, onInstall, onUpdate, onDelete }: MarketCardProps) => {
  const { t, i18n } = useTranslation();
  const { token } = theme.useToken();
  const name =
    entry.display_name ||
    (entry.display_name_key && i18n.exists(entry.display_name_key) ? t(entry.display_name_key, entry.provider_type) : entry.provider_type);
  const activeJob = job && !isTerminalState(job.state) ? job : undefined;

  const renderStatus = () => {
    const jobError = job?.errorReason === "official_checksum_mismatch" ? t("plugin.market.error.official_checksum_mismatch") : job?.error;
    const errorDetails = [jobError, pollingError].filter(Boolean).join("\n");

    if (job?.state === "failed" || errorDetails) {
      const failureLabel = pollingError
        ? t("plugin.market.job.status_unavailable")
        : t(job?.operation === "update" ? "plugin.market.error.update_failed" : "plugin.market.job.failed");
      if (!errorDetails) return <span className="text-xs text-error">{failureLabel}</span>;
      return (
        <Tooltip title={<span className="wrap-anywhere whitespace-pre-wrap">{errorDetails}</span>} trigger={["hover", "focus", "click"]}>
          <button
            type="button"
            className="cursor-help appearance-none border-0 bg-transparent p-0 text-left text-xs text-error underline decoration-dotted underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2"
          >
            {failureLabel}
          </button>
        </Tooltip>
      );
    }
    if (activeJob || entry.status === "installed" || entry.status === "not_installed") return null;

    const { color, label } = statusTags[entry.status];

    return (
      <Tag color={color} variant="filled" className="m-0 whitespace-normal">
        {t(label, entry.status)}
      </Tag>
    );
  };

  const renderActions = () => {
    const failed = job?.state === "failed";

    if (pollingError ? entry.canInstall || activeJob : entry.canInstall && failed) {
      return (
        <Button size="small" icon={<IconRefresh size={14} />} loading={busy} onClick={onRetry}>
          {t("plugin.market.action.retry")}
        </Button>
      );
    }

    if (activeJob) {
      const total = activeJob.total ?? 0;
      const downloaded = activeJob.downloaded ?? 0;
      const stage = t(jobStageLabelKey(activeJob.state));
      const detailParts = [stage];
      if (total > 0) {
        detailParts.push(`${formatBytes(downloaded)} / ${formatBytes(total)}`);
      } else if (downloaded > 0) {
        detailParts.push(formatBytes(downloaded));
      }
      if (speed && speed > 0) {
        detailParts.push(`${formatBytes(speed)}/s`);
      }
      const detail = detailParts.join(" · ");

      if (activeJob.state === "downloading" && total > 0) {
        const percent = Math.min(100, Math.max(0, Math.round((downloaded / total) * 100)));
        return (
          <Tooltip title={detail}>
            <div className="flex w-30 flex-col gap-1">
              <div className="flex items-baseline justify-between gap-1 text-xs leading-none text-info">
                <span className="truncate">{stage}</span>
                <span aria-hidden className="shrink-0 tabular-nums">
                  {percent}%
                </span>
              </div>
              <Progress size={["100%", 3]} percent={percent} showInfo={false} status="active" aria-label={stage} className="leading-none" />
            </div>
          </Tooltip>
        );
      }
      return (
        <Tooltip title={detail}>
          <span role="status" className="inline-flex items-center gap-1.5 text-xs text-info">
            <IconRefresh size={12} className="shrink-0 animate-spin" aria-hidden />
            {stage}
          </span>
        </Tooltip>
      );
    }

    if (entry.canInstall) {
      return (
        <Button color="primary" variant="filled" size="small" icon={<IconDownload size={14} />} loading={busy} onClick={onInstall}>
          {t("plugin.market.action.install")}
        </Button>
      );
    }
    const items: MenuProps["items"] = [];
    if (entry.canUpdate) items.push({ key: "update", label: t("plugin.market.action.update"), icon: <IconRefresh size={14} />, onClick: onUpdate });
    if (entry.canDelete) items.push({ key: "delete", label: t("plugin.market.action.delete"), icon: <IconTrash size={14} />, danger: true, onClick: onDelete });
    if (!items.length) return null;
    return (
      <Dropdown autoFocus placement="bottomRight" trigger={["click"]} menu={{ items }} disabled={busy}>
        <Button
          type="text"
          size="small"
          icon={<IconDots size={16} />}
          loading={busy}
          aria-haspopup="menu"
          aria-label={t("plugin.market.action.more", { name })}
        />
      </Dropdown>
    );
  };

  const actions = renderActions();

  return (
    <Card size="small" className="flex min-w-0 flex-col" classNames={{ body: "flex grow flex-col gap-3" }} styles={{ body: { padding: token.padding } }}>
      <div className="flex items-start gap-3">
        <div className="flex size-11 shrink-0 items-center justify-center rounded-xl p-2" style={{ background: token.colorFillQuaternary }}>
          {entry.icon_url ? (
            entry.official ? (
              <OfficialMarketIcon path={entry.icon_url} fallbackColor={token.colorTextTertiary} />
            ) : (
              <img src={entry.icon_url} alt="" loading="lazy" className="size-full object-contain" />
            )
          ) : (
            <IconPuzzle size={20} color={token.colorTextTertiary} />
          )}
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex items-start gap-1">
            <Tooltip title={name} trigger={["hover", "focus"]}>
              <h2 className="m-0 line-clamp-2 text-base/6 font-semibold wrap-anywhere" tabIndex={0}>
                {name}
              </h2>
            </Tooltip>
            {entry.official && (
              <div className="flex h-6 shrink-0 items-center">
                <OfficialBadge />
              </div>
            )}
          </div>
          <div className="text-xs wrap-anywhere" style={{ color: token.colorTextSecondary }}>
            {entry.source.repository || t("plugin.market.sources.local")}
            {entry.canDelete && !entry.sourceAvailable && ` · ${t("plugin.market.sources.removed")}`}
            {entry.canDelete && entry.sourceAvailable && !entry.listed && ` · ${t("plugin.market.sources.unlisted")}`}
            {entry.status === "ownership_conflict" && (
              <div>{t("plugin.market.sources.installed_from", { repository: entry.installedOrigin?.repository || t("plugin.market.sources.local") })}</div>
            )}
          </div>
        </div>
      </div>
      {(entry.capability || entry.category || entry.description || entry.has_access_schema) && (
        <div className="flex flex-col gap-1">
          {(entry.capability || entry.category || entry.has_access_schema) && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              {(entry.capability || entry.category) && (
                <Typography.Text type="secondary" className="text-xs wrap-anywhere">
                  {[
                    entry.capability && t(`plugin.market.capability.${entry.capability}`, entry.capability),
                    entry.category && t(`provider.category.${entry.category}`, entry.category),
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </Typography.Text>
              )}
              {entry.has_access_schema && (
                <Typography.Text type="secondary" className="inline-flex items-center gap-1 text-xs">
                  <IconKey size={12} aria-hidden />
                  {t("plugin.market.label.has_access_schema")}
                </Typography.Text>
              )}
            </div>
          )}
          {entry.description && <Typography.Text className="line-clamp-2 text-sm wrap-anywhere">{entry.description}</Typography.Text>}
        </div>
      )}
      <div className="mt-auto flex min-h-9 flex-wrap items-center justify-between gap-2 pt-2" style={{ borderTop: `1px solid ${token.colorBorderSecondary}` }}>
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          {entry.version && (
            <Typography.Text type="secondary" className="text-xs wrap-anywhere tabular-nums">
              v{entry.version}
            </Typography.Text>
          )}
          {renderStatus()}
        </div>
        {actions && <div className="ml-auto flex items-center">{actions}</div>}
      </div>
    </Card>
  );
};

export default MarketCard;
