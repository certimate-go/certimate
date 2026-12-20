import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { EditorState, FlowLayoutDefault } from "@flowgram.ai/fixed-layout-editor";
import { IconBrowserShare, IconBug, IconCheck, IconDots, IconDownload, IconSettings2, IconTransferOut } from "@tabler/icons-react";
import { useControllableValue, useRequest } from "ahooks";
import { Alert, App, Button, Card, Drawer, Dropdown, Empty, Skeleton, Table, type TableProps, Tooltip, Typography, theme } from "antd";
import dayjs from "dayjs";
import { ClientResponseError } from "pocketbase";

import { listByWorkflowRunId as listCertificatesByWorkflowRunId } from "@/api/collections/certificate";
import { listByWorkflowRunId as listLogsByWorkflowRunId } from "@/api/collections/workflowLog";
import { subscribe as subscribeWorkflowRun } from "@/api/collections/workflowRun";
import CertificateDetailDrawer from "@/components/certificate/CertificateDetailDrawer";
import LogsViewer, { type LogsViewerRef } from "@/components/LogsViewer";
import Show from "@/components/Show";
import { type CertificateModel } from "@/domain/certificate";
import { WorkflowLogLevel, type WorkflowLogModel } from "@/domain/workflowLog";
import { WORKFLOW_RUN_STATUSES, type WorkflowRunModel } from "@/domain/workflowRun";
import { useAntdDrawerWithData, useTriggerElement } from "@/hooks";
import { mergeCls } from "@/utils/css";
import { unwrapErrMsg } from "@/utils/error";

import WorkflowDesigner from "./designer/Designer";
import WorkflowToolbar from "./designer/Toolbar";
import WorkflowGraphExportDrawer from "./WorkflowGraphExportDrawer";
import WorkflowStatus from "./WorkflowStatus";

const UNSTABLE_RUN_STATUSES = [WORKFLOW_RUN_STATUSES.PENDING, WORKFLOW_RUN_STATUSES.PROCESSING] as string[];

export interface WorkflowRunDetailDrawerProps {
  afterClose?: () => void;
  afterDataUpdated?: (data: WorkflowRunModel) => void;
  data?: WorkflowRunModel;
  loading?: boolean;
  open?: boolean;
  popupTrigger?: React.ReactNode;
  onOpenChange?: (open: boolean) => void;
}

const WorkflowRunDetailDrawer = ({ afterClose, afterDataUpdated, data, loading, popupTrigger, ...props }: WorkflowRunDetailDrawerProps) => {
  const [open, setOpen] = useControllableValue<boolean>(props, {
    valuePropName: "open",
    defaultValuePropName: "defaultOpen",
    trigger: "onOpenChange",
  });

  const popupTriggerEl = useTriggerElement(popupTrigger, { onClick: () => setOpen(true) });

  return (
    <>
      {popupTriggerEl}

      <Drawer
        afterOpenChange={(open) => !open && afterClose?.()}
        destroyOnHidden
        open={open}
        loading={loading}
        placement="right"
        size="large"
        title={<div className="flex-1 truncate">{data ? `Workflow Run #${data.id}` : "Workflow Run"}</div>}
        onClose={() => setOpen(false)}
      >
        <Show when={!!data}>
          <WorkflowRunDetailDrawerContent afterDataUpdated={afterDataUpdated} data={data!} />
        </Show>
      </Drawer>
    </>
  );
};

const WorkflowRunDetailDrawerContent = ({ afterDataUpdated, ...props }: { data: WorkflowRunModel; afterDataUpdated?: (data: WorkflowRunModel) => void }) => {
  const { t } = useTranslation();

  const [innerData, setInnerData] = useState(props.data);
  const mergedData = { ...props.data, ...innerData };

  const unsubscriberRef = useRef<() => void>(void 0);
  useEffect(() => {
    if (UNSTABLE_RUN_STATUSES.includes(props.data.status)) {
      subscribeWorkflowRun(props.data.id, (cb) => {
        setInnerData(cb.record);
        afterDataUpdated?.(cb.record);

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
  }, [afterDataUpdated, props.data.id, props.data.status]);

  return (
    <>
      <div className="space-y-2">
        <div>
          <Alert
            title={
              <div className="flex gap-2 text-xs">
                <div className="mt-px">
                  <WorkflowStatus.Icon size="1.25em" value={mergedData.status} />
                </div>
                <div className="flex-1">
                  {mergedData.endedAt
                    ? t("workflow_run.base.description_with_time_cost", {
                        trigger: t(`workflow_run.base.trigger.${mergedData.trigger}`),
                        datetime: dayjs(mergedData.startedAt).format("YYYY-MM-DD HH:mm:ss"),
                        timeCost: dayjs(mergedData.endedAt).diff(dayjs(mergedData.startedAt), "second") + "s",
                        status: t(`workflow_run.props.status.${mergedData.status}`),
                      })
                    : t("workflow_run.base.description", {
                        trigger: t(`workflow_run.base.trigger.${mergedData.trigger}`),
                        datetime: dayjs(mergedData.startedAt).format("YYYY-MM-DD HH:mm:ss"),
                        status: t(`workflow_run.props.status.${mergedData.status}`),
                      })}
                </div>
              </div>
            }
            type={
              {
                [WORKFLOW_RUN_STATUSES.SUCCEEDED]: "success" as const,
                [WORKFLOW_RUN_STATUSES.FAILED]: "error" as const,
                [WORKFLOW_RUN_STATUSES.CANCELED]: "warning" as const,
              }[mergedData.status] ?? ("info" as const)
            }
          />
        </div>
        <div>
          <Show when={!!mergedData.error}>
            <Alert
              showIcon={false}
              title={
                <div className="flex gap-2 text-xs text-error">
                  <div className="mt-px">
                    <IconBug size="1.25em" />
                  </div>
                  <div className="flex-1">
                    <Typography.Paragraph className="mb-0! text-xs text-error" ellipsis={{ rows: 3, expandable: "collapsible" }}>
                      {mergedData.error}
                    </Typography.Paragraph>
                  </div>
                </div>
              }
              type="error"
            />
          </Show>
        </div>
      </div>

      <div className="mt-6">
        <WorkflowRunWidgetProcess data={mergedData} />
      </div>

      <div className="mt-6">
        <WorkflowRunWidgetLogs data={mergedData} />
      </div>

      <Show when={mergedData.outputs && mergedData.outputs.length > 0}>
        <div className="mt-6">
          <WorkflowRunWidgetArtifacts data={mergedData} />
        </div>
      </Show>
    </>
  );
};

const WorkflowRunWidgetProcess = ({ data }: { data: WorkflowRunModel }) => {
  const { t } = useTranslation();

  const { token: themeToken } = theme.useToken();

  const { drawerProps: graphExportDrawerProps, ...graphExportDrawer } = WorkflowGraphExportDrawer.useDrawer();

  const handleExportClick = () => {
    graphExportDrawer.open({ data: data.graph! });
  };

  return (
    <>
      <h3 className="text-base">{t("workflow_run.process")}</h3>
      <Card
        className="size-full overflow-hidden"
        styles={{
          body: { position: "relative", height: "240px", padding: 0, cursor: "grab" },
        }}
      >
        <WorkflowDesigner
          defaultEditorState={EditorState.STATE_MOUSE_FRIENDLY_SELECT.id}
          defaultLayout={FlowLayoutDefault.HORIZONTAL_FIXED_LAYOUT}
          initialData={data.graph}
          readonly
        >
          <div className="absolute bottom-4 z-10 w-full px-4">
            <div className="container">
              <div className="flex items-center justify-end gap-2">
                <WorkflowToolbar
                  style={{
                    backgroundColor: themeToken.colorBgContainer,
                    borderRadius: themeToken.borderRadius,
                  }}
                  size="small"
                  showMouseState={false}
                  showLayout={false}
                  showMinimap={false}
                  showZoomLevel={false}
                />

                <Dropdown
                  menu={{
                    items: [
                      {
                        key: "export",
                        label: t("workflow_run.process.menu.export"),
                        icon: <IconTransferOut size="1.25em" />,
                        onClick: handleExportClick,
                      },
                    ],
                  }}
                  trigger={["click"]}
                >
                  <Button icon={<IconDots size="1.25em" />} size="small" />
                </Dropdown>
              </div>
            </div>
          </div>
        </WorkflowDesigner>
      </Card>

      <WorkflowGraphExportDrawer {...graphExportDrawerProps} />
    </>
  );
};

const WorkflowRunWidgetLogs = ({ data }: { data: WorkflowRunModel }) => {
  const { t } = useTranslation();

  const { id: runId, status: runStatus } = data;

  type Log = Pick<WorkflowLogModel, "timestamp" | "level" | "message" | "data">;
  type LogGroup = { id: string; group: string; items: Log[] };
  const [listData, setListData] = useState<LogGroup[]>([]);
  const { loading, ...req } = useRequest(
    () => {
      return listLogsByWorkflowRunId(runId);
    },
    {
      refreshDeps: [runId, runStatus],
      pollingInterval: 1000,
      pollingWhenHidden: false,
      throttleWait: 500,
      onSuccess: (res) => {
        if (res.items.length === listData.flatMap((e) => e.items).length) return;

        setListData(
          res.items.reduce((acc, e) => {
            let group = acc.at(-1);
            if (!group || group.id !== e.nodeId) {
              group = { id: e.nodeId, group: e.nodeName, items: [] };
              acc.push(group);
            }
            group.items.push({ timestamp: e.timestamp, level: e.level, message: e.message, data: e.data });
            return acc;
          }, [] as LogGroup[])
        );
      },
      onFinally: () => {
        if (!UNSTABLE_RUN_STATUSES.includes(runStatus)) {
          req.cancel();
        }
      },
      onError: (err) => {
        if (err instanceof ClientResponseError && err.isAbort) {
          return;
        }

        console.error(err);

        throw err;
      },
    }
  );

  const logsViewerRef = useRef<LogsViewerRef>(null);

  const [showTimestamp, setShowTimestamp] = useState(true);
  const [showWhitespace, setShowWhitespace] = useState(true);

  const handleDownloadClick = () => {
    const filename = `certimate_workflow_run_#${runId}_logs.txt`;
    logsViewerRef.current?.download({ filename });
  };

  return (
    <>
      <div className="relative">
        <h3 className="text-base">{t("workflow_run.logs")}</h3>
        <div className="absolute top-1/2 right-0 -translate-y-1/2">
          <Dropdown
            menu={{
              items: [
                {
                  key: "show-timestamp",
                  label: t("workflow_run.logs.menu.show_timestamps"),
                  icon: <IconCheck className={showTimestamp ? "visible" : "invisible"} size="1.25em" />,
                  onClick: () => setShowTimestamp(!showTimestamp),
                },
                {
                  key: "show-whitespace",
                  label: t("workflow_run.logs.menu.show_whitespaces"),
                  icon: <IconCheck className={showWhitespace ? "visible" : "invisible"} size="1.25em" />,
                  onClick: () => setShowWhitespace(!showWhitespace),
                },
                {
                  type: "divider",
                },
                {
                  key: "download-logs",
                  label: t("workflow_run.logs.menu.download_logs"),
                  icon: <IconDownload size="1.25em" />,
                  onClick: handleDownloadClick,
                },
              ],
            }}
            trigger={["click"]}
          >
            <Button icon={<IconSettings2 size="1.25em" />} variant="text" />
          </Dropdown>
        </div>
      </div>
      <Card
        className="bg-stone-950 text-stone-200"
        styles={{
          body: { padding: "1rem 0.75rem" },
        }}
      >
        <Show when={!loading || listData.length > 0} fallback={<Skeleton active />}>
          <LogsViewer
            ref={logsViewerRef}
            items={listData.map((group) => {
              enum LogLevel {
                Info = WorkflowLogLevel.Info,
                Warn = WorkflowLogLevel.Warn,
                Error = WorkflowLogLevel.Error,
              }

              return {
                id: group.id,
                title: group.group,
                items: group.items?.map((record, index) => {
                  return {
                    id: `${group.id}-${index}`,
                    level: +record.level < LogLevel.Info ? "debug" : +record.level < LogLevel.Warn ? "info" : +record.level < LogLevel.Error ? "warn" : "error",
                    time: record.timestamp,
                    message: record.message,
                    data: record.data,
                  };
                }),
              };
            })}
            showTime={showTimestamp}
            showLineBreaks={showWhitespace}
            renderGroupTitle={(group) => (
              <div className="flex items-center overflow-hidden">
                <div className="flex-1 truncate">{group.title}</div>
                <div className="font-mono text-xs text-stone-400">{`#${group.id}`}</div>
              </div>
            )}
          />
        </Show>
      </Card>
    </>
  );
};

const WorkflowRunWidgetArtifacts = ({ data }: { data: WorkflowRunModel }) => {
  const { t } = useTranslation();

  const { notification } = App.useApp();

  const { id: runId } = data;

  const tableColumns: TableProps<CertificateModel>["columns"] = [
    {
      key: "$index",
      align: "center",
      fixed: "left",
      width: 50,
      render: (_, __, index) => index + 1,
    },
    {
      key: "type",
      title: t("workflow_run.artifacts.props.type"),
      render: () => t("workflow_run.artifacts.props.type.certificate"),
    },
    {
      key: "name",
      title: t("workflow_run.artifacts.props.name"),
      render: (_, record) => {
        return (
          <div className="max-w-full">
            <div className={mergeCls("truncate", { "line-through": !!record.deleted })}>{record.subjectAltNames}</div>
          </div>
        );
      },
    },
    {
      key: "$action",
      align: "end",
      width: 64,
      render: (_, record) => (
        <div className="flex items-center justify-end">
          <CertificateDetailDrawer
            data={record}
            popupTrigger={
              <Tooltip title={t("common.button.view")}>
                <Button color="primary" disabled={!!record.deleted} icon={<IconBrowserShare size="1.25em" />} variant="text" />
              </Tooltip>
            }
          />
        </div>
      ),
    },
  ];
  const [tableData, setTableData] = useState<CertificateModel[]>([]);
  const { loading } = useRequest(
    () => {
      // TODO: 目前输出产物只有证书
      return listCertificatesByWorkflowRunId(runId);
    },
    {
      refreshDeps: [runId],
      onSuccess: (res) => {
        setTableData(res.items);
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

  return (
    <>
      <h3 className="text-base">{t("workflow_run.artifacts")}</h3>
      <Table<CertificateModel>
        columns={tableColumns}
        dataSource={tableData}
        loading={loading}
        locale={{
          emptyText: <Empty description={t("common.text.nodata")} />,
        }}
        pagination={false}
        rowKey={(record) => record.id}
        size="medium"
      />
    </>
  );
};

WorkflowRunDetailDrawer.useDrawer = () => {
  type WorkflowRunDetailDrawerDataType = WorkflowRunDetailDrawerProps["data"];
  return useAntdDrawerWithData<WorkflowRunDetailDrawerDataType, WorkflowRunDetailDrawerProps>({
    shouldSafeUpdate: (newData, oldData) => {
      if (newData!.id !== oldData?.id) {
        console.warn(`[certimate] dirty data update (expected: ${oldData?.id}, actual: ${newData!.id})`);
        return false;
      }
    },
  });
};

export default WorkflowRunDetailDrawer;
