import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router-dom";
import { IconCircleCheck, IconDots, IconPackages, IconReload, IconServer, IconSettings, IconTrash, IconWorld } from "@tabler/icons-react";
import { Alert, App, Button, Card, Dropdown, Empty, Pagination, Skeleton, Typography, theme } from "antd";
import { ClientResponseError } from "pocketbase";

import {
  type InstallJobStatus,
  type MarketCapabilityFilter,
  type MarketEntry,
  type MarketFilter,
  type MarketPage,
  type MarketQuery,
  type PluginTarget,
  accessDependencyErrorSchema,
  deletePlugin,
  fetchMarketListing,
  getInstallStatus,
  installPlugin,
  isTerminalState,
  marketConflictSchema,
  updatePlugin,
} from "@/api/pluginmarket";
import FilterSearch, { type FilterSearchValue } from "@/components/FilterSearch";
import HTMLFragment from "@/components/HTMLFragment";
import PageHeader from "@/components/PageHeader";
import MarketCard from "@/components/plugin/MarketCard";
import MarketSourcesModal from "@/components/plugin/MarketSourcesModal";
import OfficialMarketMirrorModal from "@/components/plugin/OfficialMarketMirrorModal";
import PluginSearchSuggestion from "@/components/plugin/PluginSearchSuggestion";
import { usePluginCatalogStore } from "@/stores/pluginCatalog";

const POLL_MS = 1000;
const MAX_POLL_DELAY_MS = 30000;
const marketGridClassName = "grid grid-cols-[repeat(auto-fill,minmax(min(100%,280px),1fr))] gap-4";

const pluginTarget = (entry: MarketEntry): PluginTarget => ({ providerType: entry.provider_type, source: entry.source.id });
const cardKey = ({ source, providerType }: PluginTarget) => `${source}/${providerType}`;

const statuses = ["installed", "not_installed"] satisfies MarketFilter[];
const capabilities = ["deploy", "dns", "notify", "purge"] satisfies MarketCapabilityFilter[];
const marketFilters = ({ status, type, source }: FilterSearchValue["filters"]): Pick<MarketQuery, "status" | "capability" | "source"> => ({
  status: statuses.find((value) => value === status) ?? "all",
  capability: capabilities.find((value) => value === type) ?? "all",
  source: source ?? "",
});

type MarketSearchParams = Partial<
  Record<"page" | "perPage" | "status" | "capability" | "source" | "keyword" | "providerType" | "providerSource", string | null>
>;

const PluginList = () => {
  const { t, i18n } = useTranslation();
  const { message, modal } = App.useApp();
  const { token } = theme.useToken();
  const catalogReload = usePluginCatalogStore((s) => s.reload);
  const [searchParams, setSearchParams] = useSearchParams();

  const {
    status: statusFilter,
    capability: capabilityFilter,
    source: sourceFilter,
  } = marketFilters({
    status: searchParams.get("status") ?? undefined,
    type: searchParams.get("capability") ?? undefined,
    source: searchParams.get("source") ?? undefined,
  });
  const providerTypeParam = searchParams.get("providerType") ?? "";
  const providerSource = searchParams.get("providerSource");
  const providerType = providerSource !== null && /^[a-z0-9][a-z0-9_.-]*$/.test(providerTypeParam) ? providerTypeParam : undefined;
  const keyword = providerType ? "" : (searchParams.get("keyword")?.trim() ?? "");
  const committedSearch = providerType ?? keyword;
  const pageParam = Number(searchParams.get("page"));
  const perPageParam = Number(searchParams.get("perPage"));
  const page = Number.isSafeInteger(pageParam) && pageParam > 0 ? pageParam : 1;
  const perPage = Number.isSafeInteger(perPageParam) && perPageParam > 0 ? Math.min(perPageParam, 60) : 30;

  const [listing, setListing] = useState<MarketPage>();
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [operating, setOperating] = useState<Record<string, boolean>>({});
  const [sourcesOpen, setSourcesOpen] = useState(false);
  const [mirrorOpen, setMirrorOpen] = useState(false);
  const [jobs, setJobs] = useState<Record<string, InstallJobStatus>>({});
  const [speeds, setSpeeds] = useState<Record<string, number>>({});
  const [pollingErrors, setPollingErrors] = useState<Record<string, string>>({});
  const pollingRef = useRef(new Map<string, PluginTarget & { jobId?: string }>());
  const pollingRequestsRef = useRef<Set<string>>(new Set());
  const pollingRetryRef = useRef<Record<string, { attempts: number; nextAt: number }>>({});
  const lastSampleRef = useRef<Record<string, { bytes: number; t: number }>>({});

  const listingRequestRef = useRef({ generation: 0 });

  const updateSearchParams = useCallback(
    (changes: MarketSearchParams, replace = false) => {
      const next = new URLSearchParams(searchParams);
      for (const [key, value] of Object.entries(changes)) {
        if (value == null) next.delete(key);
        else next.set(key, value);
      }
      if (next.toString() !== searchParams.toString()) setSearchParams(next, { replace });
    },
    [searchParams, setSearchParams]
  );

  const applySearch = ({ keyword, filters }: FilterSearchValue, target?: PluginTarget) => {
    const { status, capability, source } = marketFilters(filters);
    updateSearchParams({
      page: null,
      status: status === "all" ? null : status,
      capability: capability === "all" ? null : capability,
      source: source || null,
      keyword: target ? null : keyword || null,
      providerType: target?.providerType ?? null,
      providerSource: target?.source ?? null,
    });
  };

  const suggestPlugins = async ({ keyword, filters }: FilterSearchValue) => {
    const result = await fetchMarketListing({
      page: 1,
      perPage: 10,
      keyword,
      ...marketFilters(filters),
      locale: i18n.language,
      refresh: false,
    });
    return result.items.map((entry) => ({
      key: cardKey(pluginTarget(entry)),
      label: <PluginSearchSuggestion entry={entry} />,
      data: pluginTarget(entry),
    }));
  };

  const loadListing = useCallback(
    async (refresh = false, quiet = false) => {
      const request = ++listingRequestRef.current.generation;
      if (!quiet) setLoading(true);
      setError(null);
      try {
        const data = await fetchMarketListing({
          page,
          perPage,
          keyword,
          status: statusFilter,
          capability: capabilityFilter,
          locale: i18n.language,
          refresh,
          source: providerType && providerSource !== null ? providerSource : sourceFilter,
          providerType,
        });
        if (request === listingRequestRef.current.generation) {
          if (sourceFilter && !data.sources.some(({ id }) => id === sourceFilter)) {
            updateSearchParams({ source: null, page: null }, true);
          }
          setListing(data);
        }
      } catch {
        if (request === listingRequestRef.current.generation) setError(t("plugin.market.error.load_failed"));
      } finally {
        if (request === listingRequestRef.current.generation) setLoading(false);
      }
    },
    [t, page, perPage, keyword, statusFilter, capabilityFilter, sourceFilter, providerType, providerSource, i18n.language, updateSearchParams]
  );

  const setOp = (pt: string, v: boolean) => {
    setOperating((prev) => ({ ...prev, [pt]: v }));
  };

  const clearPollingError = useCallback((pt: string) => {
    setPollingErrors((prev) => {
      if (!prev[pt]) return prev;
      const next = { ...prev };
      delete next[pt];
      return next;
    });
    delete pollingRetryRef.current[pt];
  }, []);

  const startPolling = useCallback(
    (target: PluginTarget, jobId?: string) => {
      const key = cardKey(target);
      clearPollingError(key);
      pollingRef.current.set(key, { ...target, jobId });
    },
    [clearPollingError]
  );

  const removeJob = useCallback(
    (pt: string) => {
      clearPollingError(pt);
      setJobs((prev) => {
        if (!prev[pt]) return prev;
        const next = { ...prev };
        delete next[pt];
        return next;
      });
      setSpeeds((prev) => {
        if (!prev[pt]) return prev;
        const next = { ...prev };
        delete next[pt];
        return next;
      });
      delete lastSampleRef.current[pt];
    },
    [clearPollingError]
  );

  const recordSample = useCallback((pt: string, status: InstallJobStatus) => {
    const prev = lastSampleRef.current[pt];
    const now = Date.now();
    if (status.state === "downloading" && prev && now > prev.t) {
      const dt = (now - prev.t) / 1000;
      const dd = (status.downloaded ?? 0) - prev.bytes;
      if (dt > 0 && dd >= 0) {
        setSpeeds((prev) => ({ ...prev, [pt]: dd / dt }));
      }
    }
    lastSampleRef.current[pt] = { bytes: status.downloaded ?? 0, t: now };
  }, []);

  useEffect(() => {
    const listingRequest = listingRequestRef.current;
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) void loadListing();
    });
    return () => {
      cancelled = true;
      listingRequest.generation++;
    };
  }, [loadListing, revision]);

  useEffect(() => {
    if (!listing?.refreshing || loading || error) return;
    const id = window.setTimeout(() => void loadListing(false, true), POLL_MS);
    return () => clearTimeout(id);
  }, [listing, loading, error, loadListing]);

  useEffect(() => {
    if (!listing?.activeJobs.length) return;
    for (const job of listing.activeJobs) {
      const target = { providerType: job.providerType, source: job.source.id };
      const key = cardKey(target);
      if (pollingRef.current.get(key)?.jobId !== job.id) {
        pollingRef.current.set(key, { ...target, jobId: job.id });
      }
    }
  }, [listing]);

  useEffect(() => {
    let cancelled = false;
    const id = window.setInterval(() => {
      const active = Array.from(pollingRef.current).filter(
        ([pt]) => !pollingRequestsRef.current.has(pt) && Date.now() >= (pollingRetryRef.current[pt]?.nextAt ?? 0)
      );
      active.forEach(async ([pt, target]) => {
        pollingRequestsRef.current.add(pt);
        try {
          const st = await getInstallStatus(target.providerType);
          if (cancelled || pollingRef.current.get(pt) !== target) return;
          if (st.source.id !== target.source || (target.jobId && st.id !== target.jobId)) {
            pollingRef.current.delete(pt);
            removeJob(pt);
            setRevision((prev) => prev + 1);
            return;
          }
          clearPollingError(pt);
          const reloadError = st.result?.errors?.join("\n");
          const status = st.state === "installed" && reloadError ? { ...st, state: "failed" as const, error: reloadError } : st;
          setJobs((prev) => ({ ...prev, [pt]: status }));
          recordSample(pt, status);
          if (isTerminalState(status.state)) {
            pollingRef.current.delete(pt);
            if (status.state === "installed") {
              removeJob(pt);
              message.success(t(status.operation === "update" ? "plugin.market.msg.updated" : "plugin.market.msg.installed"));
            } else {
              if (status.operation === "update") {
                message.error(
                  status.errorReason === "official_checksum_mismatch"
                    ? t("plugin.market.error.official_checksum_mismatch")
                    : status.error || t("plugin.market.error.update_failed")
                );
              }
              setSpeeds((prev) => {
                const next = { ...prev };
                delete next[pt];
                return next;
              });
              delete lastSampleRef.current[pt];
            }
            await catalogReload();
            if (!cancelled) setRevision((prev) => prev + 1);
          }
        } catch {
          if (cancelled || pollingRef.current.get(pt) !== target) return;
          const attempts = (pollingRetryRef.current[pt]?.attempts ?? 0) + 1;
          pollingRetryRef.current[pt] = { attempts, nextAt: Date.now() + Math.min(MAX_POLL_DELAY_MS, POLL_MS * 2 ** Math.min(attempts, 5)) };
          setPollingErrors((prev) => ({ ...prev, [pt]: t("plugin.market.error.status_failed") }));
        } finally {
          pollingRequestsRef.current.delete(pt);
        }
      });
    }, POLL_MS);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [t, message, catalogReload, clearPollingError, recordSample, removeJob]);

  const submitJob = async (entry: MarketEntry, operation: InstallJobStatus["operation"]) => {
    const target = pluginTarget(entry);
    const pt = cardKey(target);
    setOp(pt, true);
    try {
      const submit = operation === "update" ? updatePlugin : installPlugin;
      const initial = await submit(target);
      setJobs((prev) => ({ ...prev, [pt]: initial }));
      startPolling(target, initial.id);
    } catch (err) {
      const conflict = marketConflictSchema.safeParse(err instanceof ClientResponseError ? err.response.data : undefined);
      if (conflict.success && conflict.data.reason === "install_in_progress") {
        startPolling(target);
        return;
      }
      const msg = err instanceof Error ? err.message : t(operation === "update" ? "plugin.market.error.update_failed" : "plugin.market.error.install_failed");
      message.error(msg);
    } finally {
      setOp(pt, false);
    }
  };

  const handleDelete = async (entry: MarketEntry) => {
    const target = pluginTarget(entry);
    const pt = cardKey(target);
    setOp(pt, true);
    try {
      const result = await deletePlugin(target);
      removeJob(pt);
      await catalogReload();
      setRevision((prev) => prev + 1);
      if (result.errors?.length) throw new Error(result.errors.join("\n"));
      message.success(t("plugin.market.msg.deleted"));
    } catch (err) {
      const dependency = accessDependencyErrorSchema.safeParse(err instanceof ClientResponseError ? err.response.data : undefined);
      if (dependency.success) {
        modal.warning({
          title: t("plugin.market.error.delete_dependency_title"),
          content: t("plugin.market.error.delete_dependency", {
            name: dependency.data.providerType,
            accessType: dependency.data.accessType,
            dependents: dependency.data.dependents.join(", "),
          }),
          okText: t("common.button.confirm"),
        });
        return;
      }
      const msg = err instanceof Error ? err.message : t("plugin.market.error.delete_failed");
      message.error(msg);
    } finally {
      setOp(pt, false);
    }
  };

  const confirmDelete = (entry: MarketEntry) => {
    const pt = entry.provider_type;
    const name = entry.display_name || (entry.display_name_key ? t(entry.display_name_key, pt) : pt);
    modal.confirm({
      title: <span className="text-error">{t("plugin.market.action.delete_modal_title")}</span>,
      content: <HTMLFragment>{t("plugin.market.action.delete_modal_content", { name })}</HTMLFragment>,
      icon: (
        <span className="anticon" role="img">
          <IconTrash color="var(--color-error)" size="1em" />
        </span>
      ),
      okText: t("common.button.confirm"),
      okButtonProps: { danger: true },
      onOk: () => handleDelete(entry),
    });
  };

  const retryJob = (entry: MarketEntry, job?: InstallJobStatus) => {
    const target = pluginTarget(entry);
    if (pollingErrors[cardKey(target)]) startPolling(target, job?.id);
    else void submitJob(entry, "install");
  };

  return (
    <div className="px-6 py-4">
      <div className="container">
        <PageHeader
          title={t("plugin.page.heading")}
          description={t("plugin.page.subheading")}
          extra={
            <>
              <Button
                aria-label={t("plugin.market.action.refresh")}
                icon={<IconReload size="1.25em" />}
                loading={loading || listing?.refreshing}
                size="large"
                onClick={() => void loadListing(true)}
              />
              <Dropdown
                placement="bottomRight"
                trigger={["click"]}
                menu={{
                  items: [
                    { key: "markets", label: t("plugin.market.sources.manage"), icon: <IconSettings size={16} />, onClick: () => setSourcesOpen(true) },
                    { key: "mirror", label: t("plugin.market.mirror.title"), icon: <IconServer size={16} />, onClick: () => setMirrorOpen(true) },
                  ],
                }}
              >
                <Button aria-haspopup="menu" aria-label={t("plugin.market.action.market_actions")} icon={<IconDots size="1.25em" />} size="large" />
              </Dropdown>
            </>
          }
        />
      </div>

      <div className="container">
        <FilterSearch
          placeholder={t("plugin.market.action.search_placeholder")}
          fields={[
            {
              key: "status",
              label: t("plugin.market.filter.status"),
              icon: <IconCircleCheck size={17} />,
              options: statuses.map((value) => ({ value, label: t(`plugin.market.filter.${value}`), hint: value })),
            },
            {
              key: "type",
              label: t("plugin.market.filter.capability"),
              icon: <IconPackages size={17} />,
              options: capabilities.map((value) => ({ value, label: t(`plugin.market.capability.${value}`), hint: value })),
            },
            {
              key: "source",
              label: t("plugin.market.sources.filter"),
              icon: <IconWorld size={17} />,
              options: (listing?.sources ?? []).map(({ id, repository }) => ({ value: id, label: repository })),
            },
          ]}
          value={{
            keyword: committedSearch,
            filters: {
              status: statusFilter === "all" ? undefined : statusFilter,
              type: capabilityFilter === "all" ? undefined : capabilityFilter,
              source: sourceFilter || undefined,
            },
          }}
          suggest={suggestPlugins}
          onSearch={applySearch}
        />
        {mirrorOpen && (
          <OfficialMarketMirrorModal
            onClose={() => setMirrorOpen(false)}
            onSaved={() => {
              setMirrorOpen(false);
              setListing(
                (current) =>
                  current && {
                    ...current,
                    items: current.items.map((item) => (item.official ? { ...item, canInstall: false, canUpdate: false, icon_url: undefined } : item)),
                  }
              );
              void loadListing(true, true);
            }}
          />
        )}
        {sourcesOpen && (
          <MarketSourcesModal
            sources={listing?.sources ?? []}
            onClose={() => setSourcesOpen(false)}
            onChange={(removed) => {
              listingRequestRef.current.generation++;
              if (removed) {
                for (const [key, target] of pollingRef.current) {
                  if (target.source === removed) {
                    pollingRef.current.delete(key);
                    removeJob(key);
                  }
                }
                setListing(
                  (current) =>
                    current && {
                      ...current,
                      sources: current.sources.filter((source) => source.id !== removed),
                      items: current.items.filter((entry) => entry.source.id !== removed),
                      activeJobs: current.activeJobs.filter((job) => job.source.id !== removed),
                    }
                );
                updateSearchParams({ page: null }, true);
              }
              setRevision((previous) => previous + 1);
            }}
          />
        )}
        {listing?.syncedAt && (
          <div className="mt-3 text-end">
            <Typography.Text type="secondary" className="text-xs">
              {t("plugin.market.synced_at", { time: new Date(listing.syncedAt).toLocaleString(i18n.language) })}
            </Typography.Text>
          </div>
        )}

        <div className="mt-4 flex flex-col gap-4" aria-busy={loading}>
          {listing?.sources
            .filter((source) => source.error && (!sourceFilter || source.id === sourceFilter))
            .map((source) => (
              <Alert
                key={source.id}
                className="wrap-anywhere"
                type="warning"
                showIcon
                title={`${source.repository} · ${t(source.stale ? "plugin.market.sources.stale" : "plugin.market.sources.unavailable")}`}
                description={source.error}
              />
            ))}
          {error ? (
            <Alert
              type="error"
              title={error}
              showIcon
              action={
                <Button size="small" onClick={() => void loadListing(true)}>
                  {t("plugin.market.action.retry")}
                </Button>
              }
            />
          ) : loading ? (
            <div className={marketGridClassName} aria-hidden>
              {Array.from({ length: Math.min(perPage, 6) }, (_, index) => (
                <Card key={index} size="small" styles={{ body: { padding: token.padding } }}>
                  <Skeleton active avatar={{ shape: "square", size: "large" }} paragraph={{ rows: 2 }} />
                </Card>
              ))}
            </div>
          ) : !listing?.items.length ? (
            <Card>
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description={t(
                  committedSearch || sourceFilter || statusFilter !== "all" || capabilityFilter !== "all"
                    ? "plugin.market.empty_filtered"
                    : "plugin.market.empty"
                )}
              />
            </Card>
          ) : (
            <div className={marketGridClassName}>
              {listing.items.map((entry) => {
                const key = cardKey(pluginTarget(entry));
                const job = jobs[key] ?? entry.job;
                return (
                  <MarketCard
                    key={key}
                    entry={entry}
                    job={job}
                    pollingError={pollingErrors[key]}
                    speed={speeds[key]}
                    busy={!!operating[key]}
                    onRetry={() => retryJob(entry, job)}
                    onInstall={() => void submitJob(entry, "install")}
                    onUpdate={() => void submitJob(entry, "update")}
                    onDelete={() => confirmDelete(entry)}
                  />
                );
              })}
            </div>
          )}
        </div>
        {listing && listing.totalItems > 0 && !error && (
          <Pagination
            className="mt-4"
            align="end"
            current={listing.page}
            pageSize={perPage}
            total={listing.totalItems}
            pageSizeOptions={[15, 30, 60]}
            showSizeChanger
            disabled={loading}
            onChange={(nextPage, nextSize) => {
              updateSearchParams({ page: String(nextSize === perPage ? nextPage : 1), perPage: String(nextSize) });
            }}
          />
        )}
      </div>
    </div>
  );
};

export default PluginList;
