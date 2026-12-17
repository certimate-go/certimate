import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router-dom";
import {
  IconBox,
  IconBrowserShare,
  IconCalendar,
  IconCertificate,
  IconCircleDashed,
  IconDots,
  IconEraser,
  IconHistory,
  IconPlayerPause,
  IconReload,
  IconStopwatch,
  IconTrash,
} from "@tabler/icons-react";
import { useRequest } from "ahooks";
import { App, Button, DatePicker, Dropdown, Pagination, Tag, Tooltip } from "antd";
import dayjs, { type Dayjs } from "dayjs";
import { ClientResponseError } from "pocketbase";

import { get as getWorkflowRun, list as listWorkflowRuns, remove as removeWorkflowRun, subscribe as subscribeWorkflowRun } from "@/api/collections/workflowRun";
import { cancelRun as cancelWorkflowRun } from "@/api/workflows";
import DataList, { type DataListRowSelection } from "@/components/DataList";
import Empty from "@/components/Empty";
import SelectDropButton from "@/components/SelectDropButton";
import Show from "@/components/Show";
import SortDropButton from "@/components/SortDropButton";
import WorkflowRunDetailDrawer from "@/components/workflow/WorkflowRunDetailDrawer";
import WorkflowStatus from "@/components/workflow/WorkflowStatus";
import { WORKFLOW_TRIGGERS } from "@/domain/workflow";
import { WORKFLOW_RUN_STATUSES, type WorkflowRunModel } from "@/domain/workflowRun";
import { usePaginationParams, useZustandShallowSelector } from "@/hooks";
import { mergeCls } from "@/utils/css";
import { unwrapErrMsg } from "@/utils/error";
import { type SortDirectionType, decodeSorter, encodeSorter } from "@/utils/sort";

import useWorkflowStore from "./useWorkflowStore";

const UNSTABLE_RUN_STATUSES = [WORKFLOW_RUN_STATUSES.PENDING, WORKFLOW_RUN_STATUSES.PROCESSING] as string[];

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
        setSearchParams(
          (prev) => {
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
          },
          { replace: true }
        );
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
      <div className="flex flex-wrap items-center gap-2 overflow-hidden sm:flex-nowrap sm:gap-4">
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
            <SelectDropButton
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
                  <Button color="danger" icon={<IconTrash size="1.25em" />} iconPlacement="start" variant="text" onClick={handleBatchDeleteClick}>
                    {t("common.button.delete")}
                  </Button>
                </Show.Case>
                <Show.Default>
                  <SortDropButton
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
  onClick,
  onActionViewClick,
  onActionCancelClick,
  onActionDeleteClick,
  ...props
}: {
  item: WorkflowRunModel;
  index: number;
  onClick?: React.MouseEventHandler;
  onActionViewClick: React.MouseEventHandler;
  onActionCancelClick: React.MouseEventHandler;
  onActionDeleteClick: React.MouseEventHandler;
}) => {
  const { t } = useTranslation();

  const [innerItem, setInnerItem] = useState(props.item);
  const mergedItem = { ...props.item, ...innerItem };

  const unsubscriberRef = useRef<() => void>(void 0);
  useEffect(() => {
    if (UNSTABLE_RUN_STATUSES.includes(props.item.status)) {
      subscribeWorkflowRun(props.item.id, (cb) => {
        setInnerItem(cb.record);

        if (!UNSTABLE_RUN_STATUSES.includes(cb.record.status)) {
          unsubscriberRef.current?.();
          unsubscriberRef.current = undefined;
        }
      }).then((unsubscriber) => {
        unsubscriberRef.current = unsubscriber;
      });
    }

    return () => {
      unsubscriberRef.current?.();
      unsubscriberRef.current = undefined;
    };
  }, [props.item.id, props.item.status]);

  const isCancelDisabled = useMemo(() => !UNSTABLE_RUN_STATUSES.includes(mergedItem.status), [mergedItem.status]);
  const isDeleteDisabled = useMemo(() => !isCancelDisabled, [isCancelDisabled]);

  const hasOutputs = useMemo(() => mergedItem.outputs && mergedItem.outputs.length > 0, [mergedItem.outputs]);
  const hasOutputsAsCertificate = useMemo(
    () => hasOutputs && mergedItem.outputs!.some((output) => output.type === "ref" && output.value?.split("#")?.at(0) === "certificate"),
    [hasOutputs, mergedItem.outputs]
  );

  return (
    <div className="flex gap-4 overflow-hidden">
      <div className="flex-1 cursor-pointer overflow-hidden" onClick={onClick}>
        <div className="flex gap-x-2">
          <div className="">
            <WorkflowStatus.Icon className="size-6" type="filled" value={mergedItem.status} />
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 sm:flex-1 md:flex-3">
            <div className="flex w-full flex-auto flex-wrap items-center gap-x-2 gap-y-1 overflow-hidden">
              <span className="font-mono break-all">{`#${mergedItem.id}`}</span>
              <Tag color={mergedItem.trigger === WORKFLOW_TRIGGERS.MANUAL ? "warning" : "default"} variant="filled">
                {t(`workflow_run.props.trigger.${mergedItem.trigger.toLowerCase()}`)}
              </Tag>
              <WorkflowStatus.Tag showIcon={false} value={mergedItem.status} />
              {hasOutputs && <Tag color="default" icon={hasOutputsAsCertificate ? <IconCertificate size="1.25em" /> : <IconBox size="1.25em" />} />}
            </div>
            <div className="flex w-full items-center gap-x-4 overflow-hidden sm:hidden">
              <div className="flex items-center gap-x-2 overflow-hidden">
                <IconCalendar className="text-foreground-muted" size="1.25em" stroke="1.5" />
                <div className="flex-1 truncate text-foreground-muted">{dayjs().to(dayjs(mergedItem.startedAt))}</div>
              </div>
              <div className="flex items-center gap-x-2 overflow-hidden">
                <IconStopwatch className="text-foreground-muted" size="1.25em" stroke="1.5" />
                <div className="flex-1 truncate text-xs text-foreground-muted">
                  {mergedItem.endedAt ? `${dayjs(mergedItem.endedAt).diff(mergedItem.startedAt, "s")}s` : "-"}
                </div>
              </div>
            </div>
            <div className="flex w-full items-center gap-x-2 overflow-hidden">
              <div className="flex-1 truncate text-xs text-foreground-muted">
                {t("common.text.updated_at.value", { datetime: dayjs(mergedItem.updated).format("YYYY-MM-DD HH:mm:ss") })}
              </div>
            </div>
          </div>
          <div className="hidden gap-x-4 gap-y-1 sm:flex sm:flex-1 sm:flex-wrap md:flex-2">
            <div className="flex w-full items-center gap-x-2 overflow-hidden">
              <IconCalendar className="text-foreground-muted" size="1.25em" stroke="1.5" />
              <div className="flex-1 truncate text-foreground-muted">{dayjs().to(dayjs(mergedItem.startedAt))}</div>
            </div>
            <div className="flex w-full items-center gap-x-2 overflow-hidden">
              <IconStopwatch className="text-foreground-muted" size="1.25em" stroke="1.5" />
              <div className="flex-1 truncate text-foreground-muted">
                {mergedItem.endedAt ? `${dayjs(mergedItem.endedAt).diff(mergedItem.startedAt, "s")}s` : "-"}
              </div>
            </div>
          </div>
        </div>
      </div>
      <div>
        <div className="hidden md:flex md:items-center">
          <Tooltip title={t("workflow_run.actions.view.menu")} mouseEnterDelay={1}>
            <Button
              className="text-foreground-muted hover:text-foreground"
              icon={<IconBrowserShare size="1.25em" />}
              variant="text"
              onClick={onActionViewClick}
            />
          </Tooltip>
          <Tooltip disabled={isCancelDisabled} title={t("workflow_run.actions.cancel.menu")} mouseEnterDelay={1}>
            <Button color="yellow" disabled={isCancelDisabled} icon={<IconPlayerPause size="1.25em" />} variant="text" onClick={onActionCancelClick} />
          </Tooltip>
          <Tooltip disabled={isDeleteDisabled} title={t("workflow_run.actions.delete.menu")} mouseEnterDelay={1}>
            <Button color="danger" disabled={isDeleteDisabled} icon={<IconTrash size="1.25em" />} variant="text" onClick={onActionDeleteClick} />
          </Tooltip>
        </div>
        <div className="md:hidden">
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
    </div>
  );
};

export default WorkflowDetailRuns;
