import { useTranslation } from "react-i18next";
import { IconDots, IconDownload, IconPuzzle, IconRefresh, IconTrash } from "@tabler/icons-react";
import { Button, Card, Dropdown, type MenuProps, Progress, Tag, Tooltip, theme } from "antd";

import { type InstallJobStatus, type MarketEntry, isTerminalState } from "@/api/pluginmarket";
import OfficialBadge from "./OfficialBadge";
import OfficialMarketIcon from "./OfficialMarketIcon";

const statusLabel: Record<string, string> = {
  installed: "plugin.market.status.installed",
  update_available: "plugin.market.status.update_available",
  installed_manual: "plugin.market.status.installed_manual",
  unsupported_platform: "plugin.market.status.unsupported_platform",
  ownership_conflict: "plugin.market.status.ownership_conflict",
};

const statusColor: Record<Exclude<MarketEntry["status"], "not_installed">, string> = {
  installed: "success",
  update_available: "processing",
  installed_manual: "default",
  unsupported_platform: "default",
  ownership_conflict: "warning",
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
  const activeJob = job && !isTerminalState(job.state) ? job : undefined;

  const renderStatus = () => {
    const errorDetails = [job?.error, pollingError].filter(Boolean).join("\n");

    if (job?.state === "failed" || errorDetails) {
      const failureLabel = t(pollingError ? "plugin.market.job.status_unavailable" : "plugin.market.job.failed");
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
    if (activeJob) {
      const total = activeJob.total ?? 0;
      const downloaded = activeJob.downloaded ?? 0;
      if (activeJob.state === "downloading" && total > 0) {
        const pct = Math.min(100, Math.round((downloaded / total) * 100));
        return (
          <span className="text-xs text-blue-500">
            {t("plugin.market.job.downloading")} · {pct}%
          </span>
        );
      }
      return (
        <span className="flex items-center gap-1.5 text-xs text-blue-500">
          <IconRefresh size={10} className="animate-spin" />
          {t(jobStageLabelKey(activeJob.state))}
        </span>
      );
    }
    if (entry.status === "not_installed") return null;

    return (
      <Tag color={statusColor[entry.status]} variant="filled" className="m-0 rounded-full whitespace-normal">
        {t(statusLabel[entry.status], entry.status)}
      </Tag>
    );
  };

  const renderActions = () => {
    const failed = job?.state === "failed";

    if (entry.canInstall && (pollingError || failed)) {
      return (
        <Button size="small" icon={<IconRefresh size={14} />} loading={busy} onClick={onRetry}>
          {t("plugin.market.action.retry")}
        </Button>
      );
    }

    if (activeJob) {
      const total = activeJob.total ?? 0;
      const downloaded = activeJob.downloaded ?? 0;
      const detailParts: string[] = [t(jobStageLabelKey(activeJob.state))];
      if (total > 0) {
        const pct = Math.min(100, Math.round((downloaded / total) * 100));
        detailParts.push(`${formatBytes(downloaded)} / ${formatBytes(total)} (${pct}%)`);
      } else if (downloaded > 0) {
        detailParts.push(formatBytes(downloaded));
      }
      if (speed && speed > 0) {
        detailParts.push(`${formatBytes(speed)}/s`);
      }
      const detail = detailParts.join("  ·  ");

      if (activeJob.state === "downloading" && total > 0) {
        const pct = Math.min(100, Math.max(0, Math.round((downloaded / total) * 100)));
        return (
          <Tooltip title={detail}>
            <Progress type="circle" percent={pct} size={34} strokeWidth={10} />
          </Tooltip>
        );
      }
      return (
        <Tooltip title={detail}>
          <Tag color="processing" className="flex items-center gap-1">
            <IconRefresh size={12} className="animate-spin" />
            {activeJob.state === "downloading" ? formatBytes(downloaded) : t(jobStageLabelKey(activeJob.state))}
          </Tag>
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
    const name = entry.display_name || (entry.display_name_key ? t(entry.display_name_key, entry.provider_type) : entry.provider_type);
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

  const name =
    entry.display_name ||
    (entry.display_name_key && i18n.exists(entry.display_name_key) ? t(entry.display_name_key, entry.provider_type) : entry.provider_type);

  return (
    <Card size="small" className="flex min-w-0 flex-col" classNames={{ body: "flex grow flex-col gap-2" }} styles={{ body: { padding: 16 } }}>
      <div className="flex items-start gap-3 sm:min-h-15">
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
        <div className="min-w-0 flex-1">
          <div className="flex items-start gap-1">
            <Tooltip title={name} trigger={["hover", "focus"]}>
              <h2 className="m-0 line-clamp-2 text-sm/5 font-semibold wrap-anywhere" tabIndex={0}>
                {name}
              </h2>
            </Tooltip>
            {entry.official && (
              <div className="flex h-5 shrink-0 items-center">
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
          <div className="mt-0.5 text-xs/4 wrap-anywhere" style={{ color: token.colorTextSecondary }}>
            {entry.capability
              ? [
                  t(`plugin.market.capability.${entry.capability}`, entry.capability),
                  entry.category ? t(`provider.category.${entry.category}`, entry.category) : "",
                ]
                  .filter(Boolean)
                  .join(" · ")
              : entry.category && t(`provider.category.${entry.category}`, entry.category)}
          </div>
        </div>
      </div>
      {entry.description && (
        <div className="line-clamp-2 text-xs" style={{ color: token.colorTextSecondary }}>
          {entry.description}
        </div>
      )}
      <div className="mt-auto flex min-h-8 flex-wrap items-center justify-between gap-x-2 gap-y-1">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-xs" style={{ color: token.colorTextSecondary }}>
          {entry.version && <span className="wrap-anywhere tabular-nums">v{entry.version}</span>}
          {renderStatus()}
        </div>
        <div className="ml-auto flex items-center">{renderActions()}</div>
      </div>
    </Card>
  );
};

export default MarketCard;
