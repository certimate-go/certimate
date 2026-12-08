import { useState } from "react";
import { useTranslation } from "react-i18next";
import { IconReload } from "@tabler/icons-react";
import { useRequest } from "ahooks";
import { Button, Card, Divider, Empty, List, Pagination, Statistic, Tag, Tooltip, Typography } from "antd";
import dayjs from "dayjs";

import { getStats as getWorkflowStats } from "@/api/workflows";
import LogsViewer from "@/components/LogsViewer";
import PageSection from "@/components/PageSection";
import Show from "@/components/Show";
import { usePaginationParams } from "@/hooks";
import { listCronJobs, listLogs } from "@/repository/system";
import { getNextCronExecutions } from "@/utils/cron";
import { unwrapErrMsg } from "@/utils/error";

const SettingsDiagnostics = () => {
  return (
    <div className="space-y-6 overflow-hidden">
      <SettingsDiagnosticsLogs />

      <SettingsDiagnosticsCrons />

      <SettingsDiagnosticsWorkflowDispatcher />
    </div>
  );
};

const SettingsDiagnosticsLogs = () => {
  const { t } = useTranslation();

  const { page, pageSize, setPage } = usePaginationParams({ syncUrl: false });

  type Log = Awaited<ReturnType<typeof listLogs>>["items"][number];
  const [listData, setListData] = useState<Log[]>([]);

  const [hasMore, setHasMore] = useState(true);

  const {
    loading,
    error: loadError,
    run: refreshData,
  } = useRequest(
    () => {
      return listLogs({ page: page, perPage: pageSize });
    },
    {
      refreshDeps: [page, pageSize],
      debounceWait: 300,
      debounceLeading: true,
      onSuccess: (res) => {
        if (page === 1) {
          setListData([]);
        }

        setListData((prev) => [...prev, ...res.items]);
        setHasMore(res.items.length >= pageSize);
      },
    }
  );

  const handleReloadClick = () => {
    setPage(1);
    refreshData();
  };

  const handleLoadMoreClick = () => {
    setPage((prev) => prev + 1);
  };

  return (
    <PageSection>
      <PageSection.Card
        title={t("settings.diagnostics.logs.title")}
        extra={<Button icon={<IconReload size="1.25em" stroke="1.5" />} type="text" onClick={handleReloadClick} />}
      >
        <Card className="size-full overflow-hidden bg-stone-950 text-stone-200" styles={{ body: { padding: "0.25rem" } }}>
          <div className="relative">
            <Show>
              <Show.Case when={loading}>
                <div className="absolute top-4 right-8">
                  <Button className="pointer-none" loading>
                    Loading ...
                  </Button>
                </div>
              </Show.Case>

              <Show.Case when={listData.length === 0}>
                <div className="px-4 py-2">
                  <div className="w-full overflow-hidden">
                    <div className="text-xs/relaxed text-stone-400">{loadError ? `> ${unwrapErrMsg(loadError)}` : "> no logs avaiable"}</div>
                  </div>
                  <div className="flex w-full items-center">
                    <a onClick={handleReloadClick}>
                      <span className="text-xs">{t("common.button.reload")}</span>
                    </a>
                  </div>
                </div>
              </Show.Case>

              <Show.Default>
                <div className="py-2">
                  <LogsViewer
                    items={listData.map((record) => {
                      enum LogLevel {
                        Info = 0,
                        Warn = 4,
                        Error = 8,
                      }

                      return {
                        id: record.id,
                        level:
                          +record.level < LogLevel.Info ? "debug" : +record.level < LogLevel.Warn ? "info" : +record.level < LogLevel.Error ? "warn" : "error",
                        time: dayjs(record.created).valueOf(),
                        message: record.message,
                        data: record.data,
                      };
                    })}
                  />
                  <div className="flex w-full items-center px-3">
                    {hasMore && (
                      <a onClick={handleLoadMoreClick}>
                        <span className="text-xs">{t("settings.diagnostics.logs.button.load_more.label")}</span>
                      </a>
                    )}
                  </div>
                </div>
              </Show.Default>
            </Show>
          </div>
        </Card>
      </PageSection.Card>
    </PageSection>
  );
};

const SettingsDiagnosticsCrons = () => {
  const { t } = useTranslation();

  const { page, pageSize, setPage, setPageSize } = usePaginationParams({ syncUrl: false });

  type CronJob = Awaited<ReturnType<typeof listCronJobs>>["items"][number] & {
    nextTriggerTime: string;
  };
  const [listData, setListData] = useState<CronJob[]>([]);
  const [listTotal, setListTotal] = useState(0);

  const {
    loading,
    error: loadError,
    run: refreshData,
  } = useRequest(
    () => {
      return listCronJobs().then((res) => {
        const startIndex = (page - 1) * pageSize;
        const endIndex = startIndex + pageSize;
        return {
          items: res.items
            .slice(startIndex, endIndex)
            .map((item) => ({
              ...item,
              nextTriggerTime: dayjs(getNextCronExecutions(item.cron)[0]).format("YYYY-MM-DD HH:mm:ss"),
            }))
            .sort((a, b) => a.nextTriggerTime.localeCompare(b.nextTriggerTime)),
          totalItems: res.items.length,
        };
      });
    },
    {
      refreshDeps: [page, pageSize],
      onSuccess: (res) => {
        setListData(res.items);
        setListTotal(res.totalItems);
      },
    }
  );

  const handleReloadClick = () => {
    refreshData();
  };

  const handlePaginationChange = (page: number, pageSize: number) => {
    setPage(page);
    setPageSize(pageSize);
  };

  return (
    <PageSection>
      <PageSection.Card
        title={t("settings.diagnostics.crons.title")}
        extra={<Button icon={<IconReload size="1.25em" stroke="1.5" />} type="text" onClick={handleReloadClick} />}
      >
        <div className="space-y-4">
          <div>
            <List<CronJob>
              bordered
              dataSource={listData}
              loading={loading}
              locale={{
                emptyText: (
                  <Empty description={loadError ? unwrapErrMsg(loadError) : t("common.text.nodata")}>
                    {loadError && (
                      <Button ghost icon={<IconReload size="1.25em" />} type="primary" onClick={handleReloadClick}>
                        {t("common.button.reload")}
                      </Button>
                    )}
                  </Empty>
                ),
              }}
              rowKey={(record) => record.id}
              renderItem={(record) => (
                <List.Item>
                  <Tooltip
                    title={
                      <>
                        {t("settings.diagnostics.crons.props.next_trigger_time")}
                        <br />
                        {record.nextTriggerTime}
                      </>
                    }
                    mouseEnterDelay={1}
                    placement="topRight"
                  >
                    <div className="flex w-full items-center justify-between gap-4 overflow-hidden xl:hidden">
                      <div className="flex-1 truncate">
                        <Typography.Text>{record.id}</Typography.Text>
                      </div>
                      <div className="text-right">
                        <Typography.Text type="secondary">{record.cron}</Typography.Text>
                      </div>
                    </div>
                  </Tooltip>

                  <div className="hidden w-full items-center justify-between gap-4 overflow-hidden xl:flex">
                    <div className="flex-1 truncate">
                      <Typography.Text>{record.id}</Typography.Text>
                    </div>
                    <div className="flex items-center justify-end">
                      <Typography.Text type="secondary">{record.cron}</Typography.Text>
                      <Divider orientation="vertical" />
                      <Typography.Text type="secondary">
                        {t("settings.diagnostics.crons.props.next_trigger_time")}
                        {record.nextTriggerTime}
                      </Typography.Text>
                    </div>
                  </div>
                </List.Item>
              )}
            />
          </div>
          <Show when={page > 1 || listTotal > pageSize}>
            <div className="flex justify-end">
              <Pagination current={page} pageSize={pageSize} total={listTotal} onChange={handlePaginationChange} />
            </div>
          </Show>
        </div>
      </PageSection.Card>
    </PageSection>
  );
};

const SettingsDiagnosticsWorkflowDispatcher = () => {
  const { t } = useTranslation();

  type Statistics = Awaited<ReturnType<typeof getWorkflowStats>>["data"];
  const [statistics, setStatistics] = useState<Statistics>();

  const { loading, cancel } = useRequest(
    () => {
      return getWorkflowStats();
    },
    {
      pollingInterval: 3000,
      pollingWhenHidden: false,
      throttleWait: 1000,
      throttleLeading: true,
      onSuccess: (res) => {
        setStatistics(res.data);
      },
      onError: () => {
        if (!statistics) {
          cancel();
        }
      },
    }
  );

  return (
    <PageSection>
      <PageSection.Card title={t("settings.diagnostics.workflow_dispatcher.title")}>
        <div className="flex w-full flex-wrap items-stretch justify-center gap-4 sm:flex-nowrap">
          <Card className="w-full sm:flex-1 md:w-1/3" loading={loading && !statistics}>
            <Statistic title={t("settings.diagnostics.workflow_dispatcher.statistics.concurrency")} value={statistics?.concurrency ?? "-"} />
          </Card>

          <Tooltip
            mouseEnterDelay={1}
            placement="topLeft"
            title={
              statistics?.pendingRunIds?.length
                ? statistics?.pendingRunIds?.map((id) => (
                    <div key={id}>
                      <Tag>#{id}</Tag>
                    </div>
                  ))
                : null
            }
          >
            <Card className="w-full sm:flex-1 md:w-1/3" loading={loading && !statistics}>
              <Statistic title={t("settings.diagnostics.workflow_dispatcher.statistics.pending")} value={statistics?.pendingRunIds?.length ?? "-"} />
            </Card>
          </Tooltip>

          <Tooltip
            mouseEnterDelay={1}
            placement="topLeft"
            title={
              statistics?.processingRunIds?.length
                ? statistics?.processingRunIds?.map((id) => (
                    <div key={id}>
                      <Tag>#{id}</Tag>
                    </div>
                  ))
                : null
            }
          >
            <Card className="w-full sm:flex-1 md:w-1/3" loading={loading && !statistics}>
              <Statistic title={t("settings.diagnostics.workflow_dispatcher.statistics.processing")} value={statistics?.processingRunIds?.length ?? "-"} />
            </Card>
          </Tooltip>
        </div>
      </PageSection.Card>
    </PageSection>
  );
};

export default SettingsDiagnostics;
