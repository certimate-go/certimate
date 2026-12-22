import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  IconBox,
  IconBrowserShare,
  IconCalendar,
  IconCalendarDue,
  IconCertificate,
  IconCircleDashed,
  IconEraser,
  IconHistory,
  IconPlayerPause,
  IconReload,
  IconStopwatch,
  IconTrash,
} from "@tabler/icons-react";
import { useRequest } from "ahooks";
import { App, Button, Pagination, Tag } from "antd";
import dayjs from "dayjs";
import { ClientResponseError } from "pocketbase";

import { get as getWorkflowRun, list as listWorkflowRuns, remove as removeWorkflowRun, subscribe as subscribeWorkflowRun } from "@/api/collections/workflowRun";
import { cancelRun as cancelWorkflowRun } from "@/api/workflows";
import ActionButton from "@/components/ActionButton";
import DataList, { type DataListRowSelection } from "@/components/DataList";
import DateRangeDropButton from "@/components/DateRangeDropButton";
import Empty from "@/components/Empty";
import FilterSearch from "@/components/FilterSearch";
import HTMLFragment from "@/components/HTMLFragment";
import Show from "@/components/Show";
import SortDropButton from "@/components/SortDropButton";
import WorkflowRunDetailDrawer from "@/components/workflow/WorkflowRunDetailDrawer";
import WorkflowStatus from "@/components/workflow/WorkflowStatus";
import { WORKFLOW_TRIGGERS } from "@/domain/workflow";
import { WORKFLOW_RUN_STATUSES, type WorkflowRunModel } from "@/domain/workflowRun";
import { useListSearch, useZustandShallowSelector } from "@/hooks";
import { unwrapErrMsg } from "@/utils/error";
import { encodeSorter } from "@/utils/sort";

import useWorkflowStore from "./useWorkflowStore";

const UNSTABLE_RUN_STATUSES = [WORKFLOW_RUN_STATUSES.PENDING, WORKFLOW_RUN_STATUSES.PROCESSING] as string[];

const WorkflowDetailRuns = () => {
  const { t } = useTranslation();

  const { modal, notification } = App.useApp();

  const { workflow } = useWorkflowStore(useZustandShallowSelector(["workflow"]));

  const { searchProps, filtersHasValue, handleFilterReset, sorters, handleSorterChange, page, pageSize, handlePaginationChange } = useListSearch([
    {
      key: "status",
      label: t("workflow_run.props.status"),
      icon: <IconCircleDashed size={17} />,
      options: Object.values(WORKFLOW_RUN_STATUSES).map((value) => ({ value, label: t(`workflow_run.props.status.${value}`), hint: value })),
    },
    { key: "since", label: t("workflow_run.actions.search.since") },
    { key: "until", label: t("workflow_run.actions.search.until") },
  ]);
  const { keyword, filters } = searchProps.value;
  const sort = encodeSorter(sorters.field, sorters.direction);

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
        keyword,
        status: filters.status,
        timerange: [
          filters.since ? dayjs(filters.since).startOf("day").toDate() : undefined,
          filters.until ? dayjs(filters.until).endOf("day").toDate() : undefined,
        ],
        sort,
      });
    },
    {
      refreshDeps: [workflow.id, keyword, filters.status, filters.since, filters.until, sort, page, pageSize],
      onSuccess: (res) => {
        setListData(res.items);
        setListTotal(res.totalItems);
        setListSelectedRowKeys([]);
      },
      onError: (err) => {
        if (err instanceof ClientResponseError && err.isAbort) {
          return;
        }

        setListData([]);
        setListTotal(0);
        setListSelectedRowKeys([]);
        console.error(err);
        notification.error({ title: t("common.text.request_error"), description: unwrapErrMsg(err) });
      },
    }
  );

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
      content: <HTMLFragment>{t("workflow_run.actions.cancel.modal.content")}</HTMLFragment>,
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
      title: <span className="text-error">{t("workflow_run.actions.delete.modal.title", { name: `#${workflowRun.id}` })}</span>,
      content: <HTMLFragment>{t("workflow_run.actions.delete.modal.content")}</HTMLFragment>,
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
      title: <span className="text-error">{t("workflow_run.actions.batch_delete.modal.title")}</span>,
      content: <HTMLFragment>{t("workflow_run.actions.batch_delete.modal.content", { count: selectedRuns.length })}</HTMLFragment>,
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
      <div className="flex items-center gap-2">
        <FilterSearch {...searchProps} placeholder={t("workflow_run.actions.search.input.placeholder")} />
        <DateRangeDropButton
          aria-label={t("common.components.daterangedropbutton.button")}
          className="shrink-0"
          allowEmpty
          maxDate={dayjs()}
          placeholder={<IconCalendar size="1.25em" />}
          presets={DateRangeDropButton.PRESENTED_PRESETS_DEFAULT}
          size="large"
          value={
            filters.since || filters.until ? [filters.since ? dayjs(filters.since) : undefined, filters.until ? dayjs(filters.until) : undefined] : undefined
          }
          renderLabel={() => <IconCalendar size="1.25em" />}
          onChange={(range) =>
            searchProps.onSearch({
              keyword,
              filters: { ...filters, since: range?.[0]?.format("YYYY-MM-DD"), until: range?.[1]?.format("YYYY-MM-DD") },
            })
          }
        />
      </div>

      <div className="relative mt-4">
        <DataList<WorkflowRunModel>
          styles={{ header: { paddingTop: "0.75rem", paddingBottom: "0.75rem" } }}
          items={listData}
          empty={
            <Empty
              className="py-24"
              title={loadError ? t("common.text.nodata_failed") : t(filtersHasValue ? "workflow_run.text.no_matches" : "workflow_run.text.nodata")}
              description={loadError ? unwrapErrMsg(loadError) : filtersHasValue ? undefined : t("workflow_run.text.nodata_description")}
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
        />
      </div>

      <WorkflowRunDetailDrawer
        {...detailDrawerProps}
        afterDataUpdated={(data) => {
          setListData((prev) => prev.map((item) => (item.id === data.id ? { ...item, ...data } : item)));
        }}
      />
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
                <IconCalendarDue className="text-foreground-muted" size="1.25em" stroke="1.5" />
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
              <IconCalendarDue className="text-foreground-muted" size="1.25em" stroke="1.5" />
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
        <ActionButton.Group
          dropdownButtonProps={{
            className: "text-foreground-muted hover:text-foreground",
            variant: "text",
          }}
        >
          <ActionButton
            className="text-foreground-muted hover:text-foreground"
            icon={<IconBrowserShare size="1.25em" />}
            responsive="md"
            text={t("workflow_run.actions.view.menu")}
            variant="text"
            onClick={onActionViewClick}
          />
          <ActionButton
            color="yellow"
            disabled={isCancelDisabled}
            icon={<IconPlayerPause color={isCancelDisabled ? void 0 : "var(--color-warning)"} size="1.25em" />}
            responsive="md"
            text={<span style={{ color: isCancelDisabled ? void 0 : "var(--color-warning)" }}>{t("workflow_run.actions.cancel.menu")}</span>}
            tooltip={t("workflow_run.actions.cancel.menu")}
            variant="text"
            onClick={onActionCancelClick}
          />
          <ActionButton.Divider />
          <ActionButton
            color="danger"
            disabled={isDeleteDisabled}
            icon={<IconTrash size="1.25em" />}
            responsive="md"
            text={t("workflow_run.actions.delete.menu")}
            variant="text"
            onClick={onActionDeleteClick}
          />
        </ActionButton.Group>
      </div>
    </div>
  );
};

export default WorkflowDetailRuns;
