import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router-dom";
import { IconCheck, IconChevronDown, IconDots, IconFilter, IconRefresh, IconServer, IconSettings, IconTrash, IconX } from "@tabler/icons-react";
import { Alert, App, Button, Card, Dropdown, Empty, Pagination, Select, Skeleton, Tag, Typography, theme } from "antd";
import { ClientResponseError } from "pocketbase";

import {
  type InstallJobStatus,
  type MarketCapabilityFilter,
  type MarketEntry,
  type MarketFilter,
  type MarketPage,
  type PluginTarget,
  accessDependencyErrorSchema,
  deletePlugin,
  fetchMarketListing,
  getInstallStatus,
  installPlugin,
  isTerminalState,
  marketConflictSchema,
  officialChecksumErrorSchema,
  updatePlugin,
} from "@/api/pluginmarket";
import MarketCard from "@/components/plugin/MarketCard";
import MarketSourcesModal from "@/components/plugin/MarketSourcesModal";
import OfficialMarketMirrorModal from "@/components/plugin/OfficialMarketMirrorModal";
import PluginMarketSearch from "@/components/plugin/PluginMarketSearch";
import { usePluginCatalogStore } from "@/stores/pluginCatalog";

const POLL_MS = 1000;
const MAX_POLL_DELAY_MS = 30000;
const marketGridClassName = "grid grid-cols-[repeat(auto-fill,minmax(min(100%,280px),1fr))] gap-4";

const pluginTarget = (entry: MarketEntry): PluginTarget => ({ providerType: entry.provider_type, source: entry.source.id });
const cardKey = ({ source, providerType }: PluginTarget) => `${source}/${providerType}`;

type MarketSearch = { kind: "keyword"; keyword: string } | { kind: "plugin"; target: PluginTarget };
type MarketSearchParams = Partial<Record<"status" | "capability" | "source" | "keyword" | "providerType" | "providerSource", string | null>>;

const PluginList = () => {
  const { t, i18n } = useTranslation();
  const { message, modal } = App.useApp();
  const { token } = theme.useToken();
  const catalogReload = usePluginCatalogStore((s) => s.reload);
  const [searchParams, setSearchParams] = useSearchParams();

  const statusOptions: { value: MarketFilter; label: string }[] = [
    { value: "all", label: t("plugin.market.filter.all") },
    { value: "installed", label: t("plugin.market.filter.installed") },
    { value: "not_installed", label: t("plugin.market.filter.not_installed") },
  ];
  const capabilityOptions: { value: MarketCapabilityFilter; label: string }[] = [
    { value: "all", label: t("plugin.market.filter.all") },
    { value: "deploy", label: t("plugin.market.capability.deploy") },
    { value: "dns", label: t("plugin.market.capability.dns") },
    { value: "notify", label: t("plugin.market.capability.notify") },
    { value: "purge", label: t("plugin.market.capability.purge") },
  ];
  const statusFilter = statusOptions.find(({ value }) => value === searchParams.get("status"))?.value ?? "all";
  const capabilityFilter = capabilityOptions.find(({ value }) => value === searchParams.get("capability"))?.value ?? "all";
  const sourceFilter = searchParams.get("source") ?? "";
  const providerTypeParam = searchParams.get("providerType") ?? "";
  const providerSource = searchParams.get("providerSource");
  const providerType = providerSource !== null && /^[a-z0-9][a-z0-9_.-]*$/.test(providerTypeParam) ? providerTypeParam : undefined;
  const keyword = providerType ? "" : (searchParams.get("keyword")?.trim() ?? "");
  const committedSearch = providerType ?? keyword;
  const [view, setView] = useState({ searchParams, page: 1, searchDraft: committedSearch });
  if (view.searchParams !== searchParams) {
    setView({ searchParams, page: 1, searchDraft: committedSearch });
  }
  const { page, searchDraft } = view;

  const [listing, setListing] = useState<MarketPage>();
  const [perPage, setPerPage] = useState(30);
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [operating, setOperating] = useState<Record<string, boolean>>({});
  const [sourcesOpen, setSourcesOpen] = useState(false);
  const [mirrorOpen, setMirrorOpen] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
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
      if (next.toString() === searchParams.toString()) return false;
      setSearchParams(next, { replace });
      return true;
    },
    [searchParams, setSearchParams]
  );

  const applySearch = (search: MarketSearch, filters: MarketSearchParams = {}) => {
    const navigated = updateSearchParams({
      ...filters,
      keyword: search.kind === "keyword" ? search.keyword || null : null,
      providerType: search.kind === "plugin" ? search.target.providerType : null,
      providerSource: search.kind === "plugin" ? search.target.source : null,
    });
    if (!navigated && page !== 1) setView((current) => ({ ...current, page: 1 }));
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
            updateSearchParams({ source: null }, true);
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
              message.success(t("plugin.market.msg.installed"));
            } else {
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

  const handleInstall = async (entry: MarketEntry) => {
    const target = pluginTarget(entry);
    const pt = cardKey(target);
    setOp(pt, true);
    try {
      const initial = await installPlugin(target);
      setJobs((prev) => ({ ...prev, [pt]: initial }));
      startPolling(target, initial.id);
    } catch (err) {
      const conflict = marketConflictSchema.safeParse(err instanceof ClientResponseError ? err.response.data : undefined);
      if (conflict.success && conflict.data.reason === "install_in_progress") {
        startPolling(target);
        return;
      }
      const msg = err instanceof Error ? err.message : t("plugin.market.error.install_failed");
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
      content: t("plugin.market.action.delete_modal_content", { name }),
      icon: (
        <span className="anticon" role="img">
          <IconTrash className="text-error" size="1em" />
        </span>
      ),
      okText: t("common.button.confirm"),
      okButtonProps: { danger: true },
      onOk: () => handleDelete(entry),
    });
  };

  const handleUpdate = async (entry: MarketEntry) => {
    const target = pluginTarget(entry);
    const pt = cardKey(target);
    setOp(pt, true);
    try {
      const result = await updatePlugin(target);
      await catalogReload();
      setRevision((prev) => prev + 1);
      if (result.errors?.length) throw new Error(result.errors.join("\n"));
      message.success(t("plugin.market.msg.updated"));
    } catch (err) {
      const checksum = officialChecksumErrorSchema.safeParse(err instanceof ClientResponseError ? err.response.data : undefined);
      if (checksum.success) {
        message.error(t("plugin.market.error.official_checksum_mismatch"));
      } else {
        message.error(err instanceof Error ? err.message : t("plugin.market.error.update_failed"));
      }
    } finally {
      setOp(pt, false);
    }
  };

  const retryInstall = (entry: MarketEntry, job?: InstallJobStatus) => {
    const target = pluginTarget(entry);
    if (pollingErrors[cardKey(target)]) startPolling(target, job?.id);
    else void handleInstall(entry);
  };

  const changeStatus = (value: MarketFilter) => {
    applySearch({ kind: "keyword", keyword: searchDraft.trim() }, { status: value === "all" ? null : value });
  };
  const changeCapability = (value: MarketCapabilityFilter) => {
    applySearch({ kind: "keyword", keyword: searchDraft.trim() }, { capability: value === "all" ? null : value });
  };
  const activeFilters = [
    { value: statusFilter, options: statusOptions, clear: () => changeStatus("all"), label: t("plugin.market.filter.status") },
    { value: capabilityFilter, options: capabilityOptions, clear: () => changeCapability("all"), label: t("plugin.market.filter.capability") },
  ].filter(({ value }) => value !== "all");

  return (
    <div className="px-6 py-4">
      <header className="container mb-4 flex flex-wrap items-start justify-between gap-2 md:gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl/normal font-medium text-foreground/80">{t("plugin.page.heading")}</h1>
          <p className="text-sm text-foreground/70">{t("plugin.page.subheading")}</p>
        </div>
        <Dropdown
          placement="bottomRight"
          trigger={["click"]}
          menu={{
            items: [
              {
                key: "refresh",
                label: t("plugin.market.action.refresh"),
                icon: <IconRefresh size={16} className={listing?.refreshing ? "animate-spin" : undefined} />,
                disabled: loading || listing?.refreshing,
                onClick: () => void loadListing(true),
              },
              { type: "divider" },
              { key: "markets", label: t("plugin.market.sources.manage"), icon: <IconSettings size={16} />, onClick: () => setSourcesOpen(true) },
              { key: "mirror", label: t("plugin.market.mirror.title"), icon: <IconServer size={16} />, onClick: () => setMirrorOpen(true) },
            ],
          }}
        >
          <Button className="text-sm" size="large" icon={<IconDots size="1.25em" />} aria-haspopup="menu">
            {t("plugin.market.action.market_actions")}
          </Button>
        </Dropdown>
      </header>

      <div className="container">
        <div className="flex flex-wrap items-center gap-2 md:gap-4">
          <PluginMarketSearch
            draft={searchDraft}
            filters={{ status: statusFilter, capability: capabilityFilter, source: sourceFilter, locale: i18n.language }}
            onDraftChange={(value) => setView((current) => ({ ...current, searchDraft: value }))}
            onSearch={(value) => applySearch({ kind: "keyword", keyword: value })}
            onSelect={(target) => applySearch({ kind: "plugin", target })}
          />
          <div className="flex w-full items-center gap-2 sm:w-auto">
            <Dropdown
              autoFocus
              placement="bottomLeft"
              trigger={["click"]}
              open={filtersOpen}
              onOpenChange={setFiltersOpen}
              menu={{
                selectable: true,
                multiple: true,
                selectedKeys: [`status-${statusFilter}`, `capability-${capabilityFilter}`],
                items: [
                  {
                    type: "group",
                    label: t("plugin.market.filter.status"),
                    children: statusOptions.map(({ value, label }) => ({
                      key: `status-${value}`,
                      label,
                      icon: <IconCheck size={14} className={value === statusFilter ? undefined : "invisible"} />,
                      onClick: () => changeStatus(value),
                    })),
                  },
                  {
                    type: "group",
                    label: t("plugin.market.filter.capability"),
                    children: capabilityOptions.map(({ value, label }) => ({
                      key: `capability-${value}`,
                      label,
                      icon: <IconCheck size={14} className={value === capabilityFilter ? undefined : "invisible"} />,
                      onClick: () => changeCapability(value),
                    })),
                  },
                ],
              }}
            >
              <Button className="text-sm" icon={<IconFilter size="1.25em" />} size="large" aria-haspopup="menu" aria-expanded={filtersOpen}>
                {t("plugin.market.filter.label")}
                <IconChevronDown size={14} />
              </Button>
            </Dropdown>
            <Select
              size="large"
              className="min-w-0 flex-1 sm:w-48 sm:flex-none"
              aria-label={t("plugin.market.sources.filter")}
              value={sourceFilter}
              options={[
                { value: "", label: t("plugin.market.sources.all") },
                ...(listing?.sources ?? []).map((source) => ({ value: source.id, label: source.repository })),
              ]}
              onChange={(value) => applySearch({ kind: "keyword", keyword: searchDraft.trim() }, { source: value || null })}
            />
          </div>
        </div>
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
                setView((current) => ({ ...current, page: 1 }));
              }
              setRevision((previous) => previous + 1);
            }}
          />
        )}
        {(activeFilters.length > 0 || listing?.syncedAt) && (
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
            {activeFilters.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {activeFilters.map(({ value, options, clear, label }) => (
                  <Tag
                    key={label}
                    closeIcon={<IconX size={12} aria-label={t("plugin.market.filter.clear", { filter: label })} />}
                    onClose={clear}
                    className="m-0"
                  >
                    {options.find((option) => option.value === value)?.label}
                  </Tag>
                ))}
              </div>
            )}
            {listing?.syncedAt && (
              <Typography.Text type="secondary" className="text-xs sm:ml-auto">
                {t("plugin.market.synced_at", { time: new Date(listing.syncedAt).toLocaleString(i18n.language) })}
              </Typography.Text>
            )}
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
                    onRetry={() => retryInstall(entry, job)}
                    onInstall={() => void handleInstall(entry)}
                    onUpdate={() => void handleUpdate(entry)}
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
              setView((current) => ({ ...current, page: nextSize === perPage ? nextPage : 1 }));
              setPerPage(nextSize);
            }}
          />
        )}
      </div>
    </div>
  );
};

export default PluginList;
