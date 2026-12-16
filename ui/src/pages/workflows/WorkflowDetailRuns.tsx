import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router-dom";
import {
  IconBox,
  IconBrowserShare,
  IconCertificate,
  IconCircleDashed,
  IconDots,
  IconEraser,
  IconHistory,
  IconPlayerPause,
  IconReload,
  IconTrash,
} from "@tabler/icons-react";
import { useRequest } from "ahooks";
import { App, Button, DatePicker, Divider, Dropdown, Pagination, Space, Tag } from "antd";
import dayjs, { type Dayjs } from "dayjs";
import { ClientResponseError } from "pocketbase";

import { get as getWorkflowRun, list as listWorkflowRuns, remove as removeWorkflowRun, subscribe as subscribeWorkflowRun } from "@/api/collections/workflowRun";
import { cancelRun as cancelWorkflowRun } from "@/api/workflows";
import DataList, { type DataListRowSelection } from "@/components/DataList";
import Empty from "@/components/Empty";
import SelectDropdownButton from "@/components/SelectDropdownButton";
import Show from "@/components/Show";
import SortDropdownButton from "@/components/SortDropdownButton";
import WorkflowRunDetailDrawer from "@/components/workflow/WorkflowRunDetailDrawer";
import WorkflowStatus from "@/components/workflow/WorkflowStatus";
import { WORKFLOW_TRIGGERS } from "@/domain/workflow";
import { WORKFLOW_RUN_STATUSES, type WorkflowRunModel } from "@/domain/workflowRun";
import { usePaginationParams, useZustandShallowSelector } from "@/hooks";
import { mergeCls } from "@/utils/css";
import { unwrapErrMsg } from "@/utils/error";
import { type SortDirectionType, decodeSorter, encodeSorter } from "@/utils/sort";

import useWorkflowStore from "./useWorkflowStore";

const WorkflowDetailRuns = () => {
  const [searchParams, setSearchParams] = useSearchParams();

  const { t } = useTranslation();

  const { modal, notification } = App.useApp();

  const { workflow } = useWorkflowStore(useZustandShallowSelector(["workflow"]));

  const [filters, setFilters] = useState<Record<string, unknown>>(() => {
    return {
      status: searchParams.get("status") || void 0,
      since: searchParams.get("since") || void 0,
      until: searchParams.get("until") || void 0,
    };
  });
  const filtersHasValue = Object.keys(filters).some((key) => !!filters[key]);
  const [sorters, setSorters] = useState<{ field: string; direction: SortDirectionType }>(() => {
    const sorter = decodeSorter(searchParams.get("sortBy"));
    return { field: sorter.value || "created", direction: sorter.direction || "desc" };
  });
  const { page, pageSize, setPage, setPageSize } = usePaginationParams({ syncUrl: true });

  const [listData, setListData] = useState<WorkflowRunModel[]>([]);
  const [listTotal, setListTotal] = useState<number>(0);
  const [listSelectedRowKeys, setListSelectedRowKeys] = useState<string[]>([]);
  const listRowSelection: DataListRowSelection = {
    selectedRowKeys: listSelectedRowKeys,
    onChange: (selectedRowKeys) => {
      setListSelectedRowKeys(selectedRowKeys as string[]);
    },
  };

  const {
    loading,
    error: loadError,
    run: refreshData,
  } = useRequest(
    () => {
      return listWorkflowRuns({
        workflowId: workflow.id,
        page: page,
        perPage: pageSize,
        status: filters["status"] as string,
        timerange: [filters["since"] as string, filters["until"] as string],
        sort: encodeSorter(sorters.field, sorters.direction),
      });
    },
    {
      refreshDeps: [workflow.id, filters, sorters, page, pageSize],
      onBefore: () => {
        setSearchParams((prev) => {
          const filterStatus = filters["status"] as string;
          if (filterStatus) prev.set("status", filterStatus);
          else prev.delete("status");

          const filterSince = filters["since"] as string;
          if (filterSince) prev.set("since", filterSince);
          else prev.delete("since");

          const filterUntil = filters["until"] as string;
          if (filterUntil) prev.set("until", filterUntil);
          else prev.delete("until");

          const sorter = encodeSorter(sorters.field, sorters.direction);
          if (sorter) prev.set("sortBy", sorter);
          else prev.delete("sortBy");

          prev.set("page", page.toString());
          prev.set("perPage", pageSize.toString());

          return prev;
        });
      },
      onSuccess: (res) => {
        setListData(res.items);
        setListTotal(res.totalItems);
        setListSelectedRowKeys([]);
      },
      onError: (err) => {
        if (err instanceof ClientResponseError && err.isAbort) {
          return;
        }

        console.error(err);
        notification.error({ title: t("common.text.request_error"), description: unwrapErrMsg(err) });

        throw err;
      },
    }
  );

  useEffect(() => {
    const unsubscribers = new Map<string, () => void>();
    const items = listData.filter((e) => e.status === WORKFLOW_RUN_STATUSES.PENDING || e.status === WORKFLOW_RUN_STATUSES.PROCESSING);
    for (const item of items) {
      subscribeWorkflowRun(item.id, (cb) => {
        setListData((prev) => {
          const index = prev.findIndex((e) => e.id === item.id);
          if (index !== -1) {
            prev[index] = cb.record;
          }
          return [...prev];
        });

        if (cb.record.status !== WORKFLOW_RUN_STATUSES.PENDING && cb.record.status !== WORKFLOW_RUN_STATUSES.PROCESSING) {
          unsubscribers.get(cb.record.id)?.();
          unsubscribers.delete(cb.record.id);
        }
      }).then((unsubscriber) => {
        unsubscribers.set(item.id, unsubscriber);
      });
    }

    return () => {
      for (const unsubscriber of unsubscribers.values()) {
        unsubscriber();
      }
      unsubscribers.clear();
    };
  }, [listData]);

  const handleFilterStatusChange = (value?: string) => {
    setFilters((prev) => ({ ...prev, status: value || void 0 }));
    setPage(1);
  };

  const handleFilterTimeRangeChange = (value: [Dayjs | null, Dayjs | null] | null) => {
    setFilters((prev) => ({ ...prev, since: value?.[0]?.format("YYYY-MM-DD"), until: value?.[1]?.format("YYYY-MM-DD") }));
    setPage(1);
  };

  const handleFilterReset = () => {
    setFilters({});
    setPage(1);
  };

  const handleSorterChange = (value: string, direction: SortDirectionType) => {
    setSorters({ field: value, direction });
    setPage(1);
  };

  const handlePaginationChange = (page: number, pageSize: number) => {
    if (loading) return;

    setPage(page);
    setPageSize(pageSize);
  };

  const handleReloadClick = () => {
    if (loading) return;

    refreshData();
  };

  const { drawerProps: detailDrawerProps, ...detailDrawer } = WorkflowRunDetailDrawer.useDrawer();

  const handleRecordDetailClick = (workflowRun: WorkflowRunModel) => {
    const drawer = detailDrawer.open({ data: workflowRun, loading: true });
    getWorkflowRun(workflowRun.id).then((data) => {
      drawer.safeUpdate({ data, loading: false });
    });
  };

  const handleRecordCancelClick = (workflowRun: WorkflowRunModel) => {
    modal.confirm({
      title: t("workflow_run.actions.cancel.modal.title"),
      content: <div dangerouslySetInnerHTML={{ __html: t("workflow_run.actions.cancel.modal.content") }} />,
      onOk: async () => {
        try {
          const resp = await cancelWorkflowRun(workflow.id, workflowRun.id);
          if (resp) {
            refreshData();
          }
        } catch (err) {
          console.error(err);
          notification.error({ title: t("common.text.request_error"), description: unwrapErrMsg(err) });
        }
      },
    });
  };

  const handleRecordDeleteClick = (workflowRun: WorkflowRunModel) => {
    modal.confirm({
      title: <div className="text-error">{t("workflow_run.actions.delete.modal.title", { name: `#${workflowRun.id}` })}</div>,
      content: <div dangerouslySetInnerHTML={{ __html: t("workflow_run.actions.delete.modal.content") }} />,
      icon: (
        <span className="anticon" role="img">
          <IconTrash color="var(--color-error)" size="1em" />
        </span>
      ),
      okText: t("common.button.confirm"),
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          const resp = await removeWorkflowRun(workflowRun);
          if (resp) {
            setListData((prev) => prev.filter((item) => item.id !== workflowRun.id));
            refreshData();
          }
        } catch (err) {
          console.error(err);
          notification.error({ title: t("common.text.request_error"), description: unwrapErrMsg(err) });
        }
      },
    });
  };

  const handleBatchDeleteClick = () => {
    let selectedRuns = listData.filter((item) => listSelectedRowKeys.includes(item.id));
    if (selectedRuns.length === 0) {
      return;
    }

    modal.confirm({
      title: <div className="text-error">{t("workflow_run.actions.batch_delete.modal.title")}</div>,
      content: <div dangerouslySetInnerHTML={{ __html: t("workflow_run.actions.batch_delete.modal.content", { count: selectedRuns.length }) }} />,
      icon: (
        <span className="anticon" role="img">
          <IconTrash color="var(--color-error)" size="1em" />
        </span>
      ),
      okText: t("common.button.confirm"),
      okButtonProps: { danger: true },
      onOk: async () => {
        // 未结束的记录不允许删除
        selectedRuns = selectedRuns.filter(
          (record) => !([WORKFLOW_RUN_STATUSES.PENDING, WORKFLOW_RUN_STATUSES.PROCESSING] as string[]).includes(record.status)
        );
        try {
          const resp = await removeWorkflowRun(selectedRuns);
          if (resp) {
            setListData((prev) => prev.filter((item) => !listSelectedRowKeys.includes(item.id)));
            setListTotal((prev) => prev - selectedRuns.length);
            setListSelectedRowKeys([]);
            refreshData();
          }
        } catch (err) {
          console.error(err);
          notification.error({ title: t("common.text.request_error"), description: unwrapErrMsg(err) });
        }
      },
    });
  };

  return (
    <div className="container">
      <div className="flex flex-wrap items-center gap-4 overflow-hidden sm:flex-nowrap">
        <div className="w-full flex-1 sm:w-auto md:max-w-160">
          <DatePicker.RangePicker
            className="w-full"
            classNames={{
              root: "h-[40px]",
              input: "text-sm! placeholder:text-sm!",
            }}
            allowClear
            allowEmpty
            disabled={loading}
            placeholder={[t("workflow_run.actions.search.filter.since.placeholder"), t("workflow_run.actions.search.filter.until.placeholder")]}
            size="large"
            value={
              filters["since"] || filters["until"]
                ? [filters["since"] ? dayjs(filters["since"] as string) : null, filters["until"] ? dayjs(filters["until"] as string) : null]
                : null
            }
            onChange={handleFilterTimeRangeChange}
          />
        </div>
        <div className="flex w-full items-center gap-x-2 sm:w-auto sm:gap-x-4">
          <div className="max-w-full min-w-32 flex-1 sm:max-w-48 sm:flex-auto md:max-w-60">
            <SelectDropdownButton
              className={mergeCls("w-full text-sm", { ["text-foreground-muted"]: !filters["status"] })}
              allowClear
              disabled={loading}
              options={[
                {
                  value: "",
                  icon: <IconCircleDashed className="block size-full" />,
                  label: t("workflow_run.props.status.any"),
                },
                ...Object.values(WORKFLOW_RUN_STATUSES).map((e) => ({
                  value: e,
                  icon: <WorkflowStatus.Icon className="block size-full" animated={false} value={e} />,
                  label: t(`workflow_run.props.status.${e.toLowerCase()}`),
                })),
              ]}
              placeholder={
                <div className="flex items-center gap-2">
                  <IconCircleDashed size="1.25em" />
                  <span className="flex-1 truncate">{t("workflow_run.actions.search.filter.status.placeholder")}</span>
                </div>
              }
              size="large"
              value={filters["status"] as string}
              variant="filled"
              onChange={handleFilterStatusChange}
            />
          </div>
          {filtersHasValue && (
            <div>
              <Button
                className="text-foreground-muted hover:text-foreground"
                disabled={loading}
                icon={<IconEraser size="1.25em" />}
                size="large"
                variant="filled"
                onClick={handleFilterReset}
              />
            </div>
          )}
        </div>
      </div>

      <div className="relative mt-4">
        <DataList<WorkflowRunModel>
          styles={{ header: { paddingTop: "0.75rem", paddingBottom: "0.75rem" } }}
          items={listData}
          empty={
            <Empty
              className="py-24"
              title={loadError ? t("common.text.nodata_failed") : t("workflow_run.text.nodata")}
              description={loadError ? unwrapErrMsg(loadError) : t("workflow_run.text.nodata_description")}
              icon={<IconHistory size={24} />}
              extra={
                loadError ? (
                  <Button className="text-inherit" icon={<IconReload size="1.25em" />} onClick={handleReloadClick}>
                    {t("common.button.reload")}
                  </Button>
                ) : (
                  <>
                    {filtersHasValue && (
                      <Button className="text-inherit" icon={<IconEraser size="1.25em" />} onClick={handleFilterReset}>
                        {t("common.button.reset_filters")}
                      </Button>
                    )}
                  </>
                )
              }
            />
          }
          header={{
            extra: (
              <Show>
                <Show.Case when={listSelectedRowKeys.length > 0}>
                  <Button color="danger" icon={<IconTrash size="1.25em" />} iconPlacement="start" variant="filled" onClick={handleBatchDeleteClick}>
                    {t("common.button.delete")}
                  </Button>
                </Show.Case>
                <Show.Default>
                  <SortDropdownButton
                    options={[
                      { value: "status", label: t("workflow_run.actions.search.sorter.status.label") },
                      { value: "startedAt", label: t("workflow_run.actions.search.sorter.started_at.label") },
                      { value: "created", label: t("workflow_run.actions.search.sorter.created_at.label") },
                    ]}
                    type="text"
                    value={sorters.field}
                    direction={sorters.direction}
                    onChange={handleSorterChange}
                  />
                </Show.Default>
              </Show>
            ),
          }}
          loading={loading}
          renderItem={(item, index) => (
            <WorkflowDetailRunListItem
              item={item}
              index={index}
              onClick={() => handleRecordDetailClick(item)}
              onActionViewClick={() => handleRecordDetailClick(item)}
              onActionCancelClick={() => handleRecordCancelClick(item)}
              onActionDeleteClick={() => handleRecordDeleteClick(item)}
            />
          )}
          rowKey="id"
          rowSelection={listRowSelection}
          showHeader
        />

        <Pagination
          className="mt-4 justify-end"
          current={page}
          disabled={loading}
          pageSize={pageSize}
          showSizeChanger
          total={listTotal}
          onChange={handlePaginationChange}
          onShowSizeChange={handlePaginationChange}
        />
      </div>

      <WorkflowRunDetailDrawer {...detailDrawerProps} />
    </div>
  );
};

const WorkflowDetailRunListItem = ({
  item,
  onClick,
  onActionViewClick,
  onActionCancelClick,
  onActionDeleteClick,
}: {
  item: WorkflowRunModel;
  index: number;
  onClick?: React.MouseEventHandler;
  onActionViewClick: React.MouseEventHandler;
  onActionCancelClick: React.MouseEventHandler;
  onActionDeleteClick: React.MouseEventHandler;
}) => {
  const { t } = useTranslation();

  const isCancelDisabled = useMemo(() => ([WORKFLOW_RUN_STATUSES.PENDING, WORKFLOW_RUN_STATUSES.PROCESSING] as string[]).includes(item.status), [item.status]);
  const isDeleteDisabled = useMemo(() => !isCancelDisabled, [isCancelDisabled]);

  const hasOutputs = useMemo(() => item.outputs && item.outputs.length > 0, [item.outputs]);
  const hasOutputsAsCertificate = useMemo(
    () => hasOutputs && item.outputs!.some((output) => output.type === "ref" && output.value?.split("#")?.at(0) === "certificate"),
    [hasOutputs, item.outputs]
  );

  return (
    <div className="flex gap-2 overflow-hidden sm:gap-4">
      <div className="flex-1 cursor-pointer overflow-hidden" onClick={onClick}>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 sm:gap-x-4">
          <div className="flex w-full flex-auto items-center gap-2 sm:w-auto sm:flex-1">
            <WorkflowStatus.Icon className="size-4" value={item.status} />
            <div className="flex-1">
              <span>{dayjs(item.startedAt).format("YYYY-MM-DD HH:mm:ss")}</span>
              <Tag className="ml-2" color={item.trigger === WORKFLOW_TRIGGERS.MANUAL ? "warning" : "default"} variant="filled">
                {t(`workflow_run.props.trigger.${item.trigger.toLowerCase()}`)}
              </Tag>
              <WorkflowStatus.Tag className="ml-2" showIcon={false} value={item.status} variant="solid" />
              {hasOutputs && (
                <Tag className="ml-2" color="default" variant="solid">
                  {hasOutputsAsCertificate ? <IconCertificate size="1.25em" /> : <IconBox size="1.25em" />}
                </Tag>
              )}
            </div>
          </div>
          <div className="flex w-full items-center gap-2">
            <div className="size-4"></div>
            <div className="overflow-hidden text-xs text-foreground-muted">
              <Space align="center" separator={<Divider className="mt-1 hidden sm:block" orientation="vertical" />} size={0}>
                <div className="truncate font-mono">{`#${item.id}`}</div>
                <div className="hidden truncate sm:block">
                  {t("common.text.updated_at.value", { datetime: dayjs(item.updated).format("YYYY-MM-DD HH:mm:ss") })}
                </div>
              </Space>
            </div>
          </div>
        </div>
      </div>
      <div>
        <Dropdown
          menu={{
            items: [
              {
                key: "view",
                label: t("workflow_run.actions.view.menu"),
                icon: <IconBrowserShare size="1.25em" />,
                onClick: (e) => onActionViewClick(e.domEvent as React.MouseEvent),
              },
              {
                key: "cancel",
                disabled: isCancelDisabled,
                icon: <IconPlayerPause color={isCancelDisabled ? void 0 : "var(--color-warning)"} size="1.25em" />,
                label: <span style={{ color: isCancelDisabled ? void 0 : "var(--color-warning)" }}>{t("workflow_run.actions.cancel.menu")}</span>,
                onClick: (e) => onActionCancelClick(e.domEvent as React.MouseEvent),
              },
              {
                type: "divider",
              },
              {
                key: "delete",
                danger: true,
                disabled: isDeleteDisabled,
                icon: <IconTrash size="1.25em" />,
                label: t("workflow_run.actions.delete.menu"),
                onClick: (e) => onActionDeleteClick(e.domEvent as React.MouseEvent),
              },
            ],
          }}
          trigger={["click"]}
        >
          <Button className="text-foreground-muted hover:text-foreground" icon={<IconDots size="1.25em" />} type="text" />
        </Dropdown>
      </div>
    </div>
  );
};

export default WorkflowDetailRuns;
