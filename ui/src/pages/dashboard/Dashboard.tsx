import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import {
  IconActivity,
  IconAlertHexagon,
  IconBox,
  IconBrowserShare,
  IconCalendarDue,
  IconCertificate,
  IconCirclePlus,
  IconClockExclamation,
  IconConfetti,
  IconExternalLink,
  IconHexagonLetterC,
  IconHexagonLetterX,
  IconHierarchy3,
  IconHistory,
  IconPlugConnected,
  IconReload,
  IconRoute,
} from "@tabler/icons-react";
import { useRequest } from "ahooks";
import { App, Button, Card, Col, Row, Segmented, Tag, Tooltip } from "antd";
import dayjs from "dayjs";
import { ClientResponseError } from "pocketbase";

import { get as getWorkflowRun, list as listWorkflowRuns } from "@/api/collections/workflowRun";
import { get as getStatistics } from "@/api/statistics";
import DataList from "@/components/DataList";
import Empty from "@/components/Empty";
import PageHeader from "@/components/PageHeader";
import Show from "@/components/Show";
import WorkflowRunDetailDrawer from "@/components/workflow/WorkflowRunDetailDrawer";
import WorkflowStatus from "@/components/workflow/WorkflowStatus";
import { APP_DOWNLOAD_URL } from "@/domain/app";
import { type WorkflowRunModel } from "@/domain/workflowRun";
import { useAppVersionChecker, useBrowserResponsive, useBrowserTheme } from "@/hooks";
import { mergeCls } from "@/utils/css";
import { unwrapErrMsg } from "@/utils/error";

const Dashboard = () => {
  const { t } = useTranslation();

  return (
    <div className="px-6 py-4">
      <div className="container">
        <PageHeader title={t("dashboard.page.heading")} />
      </div>

      <div className="container">
        <div className="-mt-2">
          <StatisticCards />
        </div>

        <div className="mt-6">
          <Shortcuts />
        </div>

        <div className="mt-6">
          <WorkflowRunList />
        </div>
      </div>
    </div>
  );
};

const StatisticCard = ({
  className,
  style,
  label,
  loading,
  icon,
  value,
  onClick,
}: {
  className?: string;
  style?: React.CSSProperties;
  label: React.ReactNode;
  loading?: boolean;
  icon: React.ReactNode;
  value?: string | number | React.ReactNode;
  onClick?: () => void;
}) => {
  return (
    <Card
      className={mergeCls("size-full overflow-hidden ", className)}
      style={style}
      styles={{ body: { padding: 0 } }}
      hoverable
      loading={loading}
      variant="borderless"
      onClick={onClick}
      role={onClick ? "button" : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={(event) => {
        if (onClick && (event.key === "Enter" || event.key === " ")) {
          event.preventDefault();
          onClick();
        }
      }}
    >
      <div className="relative overflow-hidden pt-6 pr-4 pb-4 pl-6">
        <div className="absolute inset-0 z-0 bg-stone-200 opacity-10">
          <div
            className="size-full"
            style={{
              backgroundImage:
                "linear-gradient(rgba(255, 255, 255, 0.8) 1px, transparent 1px), linear-gradient(90deg, rgba(255, 255, 255, 0.8) 1px, transparent 1px)",
              backgroundSize: "20px 20px",
            }}
          />
        </div>
        <div className="mb-2">
          <div className="line-clamp-2 text-sm font-medium text-white/75">{label}</div>
        </div>
        <div className="relative flex items-center justify-between">
          <div className="truncate text-4xl font-medium text-white">{value}</div>
          <div className="flex size-12 items-center justify-center rounded-full bg-white/25 p-3 text-white/75">{icon}</div>
        </div>
      </div>
    </Card>
  );
};

const StatisticCards = () => {
  const navigate = useNavigate();

  const { t } = useTranslation();

  const { theme: browserTheme } = useBrowserTheme();

  const { notification } = App.useApp();

  const cardGridSpans = {
    xs: { flex: "50%" },
    md: { flex: "50%" },
    lg: { flex: "33.3333%" },
    xl: { flex: "33.3333%" },
    xxl: { flex: "calc(100% / 6)" },
  };
  const cardStylesFn = (color: string) => ({
    background:
      browserTheme === "dark"
        ? `linear-gradient(135deg, color-mix(in srgb, ${color} 50%, black 20%) 0%, color-mix(in srgb, ${color} 50%, white 20%) 100%)`
        : `linear-gradient(135deg, color-mix(in srgb, ${color} 80%, black 30%) 0%, color-mix(in srgb, ${color} 80%, white 30%) 100%)`,
  });

  const { data: statistics, loading } = useRequest(
    async () => {
      const res = await getStatistics();
      return res.data;
    },
    {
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
    <Row className="justify-stretch" gutter={[16, 16]}>
      <Col className="overflow-hidden" {...cardGridSpans}>
        <StatisticCard
          style={cardStylesFn("var(--color-info)")}
          icon={<IconHexagonLetterC size={48} />}
          label={t("dashboard.statistics.all_certificates")}
          loading={loading}
          value={statistics?.certificateTotal ?? "-"}
          onClick={() => navigate("/certificates")}
        />
      </Col>
      <Col className="overflow-hidden" {...cardGridSpans}>
        <StatisticCard
          style={cardStylesFn("var(--color-primary)")}
          icon={<IconClockExclamation size={48} />}
          label={t("dashboard.statistics.expiring_without_replacement")}
          loading={loading}
          value={statistics?.certificateExpiringWithoutReplacement ?? "-"}
          onClick={() => navigate("/certificates?state=expiringWithoutReplacement")}
        />
      </Col>
      <Col className="overflow-hidden" {...cardGridSpans}>
        <StatisticCard
          style={cardStylesFn("var(--color-warning)")}
          icon={<IconAlertHexagon size={48} />}
          label={t("dashboard.statistics.expiring_soon_certificates")}
          loading={loading}
          value={statistics?.certificateExpiringSoon ?? "-"}
          onClick={() => navigate("/certificates?state=expiringSoon")}
        />
      </Col>
      <Col className="overflow-hidden" {...cardGridSpans}>
        <StatisticCard
          style={cardStylesFn("var(--color-error)")}
          icon={<IconHexagonLetterX size={48} />}
          label={t("dashboard.statistics.expired_certificates")}
          loading={loading}
          value={statistics?.certificateExpired ?? "-"}
          onClick={() => navigate("/certificates?state=expired")}
        />
      </Col>
      <Col className="overflow-hidden" {...cardGridSpans}>
        <StatisticCard
          style={cardStylesFn("var(--color-info)")}
          icon={<IconRoute size={48} />}
          label={t("dashboard.statistics.all_workflows")}
          loading={loading}
          value={statistics?.workflowTotal ?? "-"}
          onClick={() => navigate("/workflows")}
        />
      </Col>
      <Col className="overflow-hidden" {...cardGridSpans}>
        <StatisticCard
          style={cardStylesFn("var(--color-success)")}
          icon={<IconActivity size={48} />}
          label={t("dashboard.statistics.enabled_workflows")}
          loading={loading}
          value={statistics?.workflowEnabled ?? "-"}
          onClick={() => navigate("/workflows?state=enabled")}
        />
      </Col>
    </Row>
  );
};

const Shortcuts = () => {
  const navigate = useNavigate();

  const { t } = useTranslation();

  const { hasUpdate } = useAppVersionChecker();

  return (
    <>
      <h2 className="text-base">{t("dashboard.shortcut")}</h2>
      <div className="flex items-center gap-4 not-md:flex-wrap">
        <Button
          className="shadow-sm"
          icon={<IconCirclePlus color="var(--color-primary)" size="1.25em" />}
          size="large"
          onClick={() => navigate("/workflows/new")}
        >
          <span className="text-sm">{t("dashboard.shortcut.create_workflow")}</span>
        </Button>
        <Button className="shadow-sm" icon={<IconPlugConnected color="var(--color-info)" size="1.25em" />} size="large" onClick={() => navigate("/acme/ca")}>
          <span className="text-sm">{t("dashboard.shortcut.configure_ca")}</span>
        </Button>
        {hasUpdate && (
          <Button
            className="shadow-sm"
            icon={<IconConfetti className="animate-bounce" color="var(--color-error)" size="1.25em" />}
            size="large"
            onClick={() => window.open(APP_DOWNLOAD_URL, "_blank")}
          >
            <span className="text-sm">{t("dashboard.shortcut.upgrade")}</span>
          </Button>
        )}
      </div>
    </>
  );
};

const WorkflowRunList = () => {
  const navigate = useNavigate();

  const { t } = useTranslation();

  const { notification } = App.useApp();

  const [listFailedOnly, setListFailedOnly] = useState(false);
  const [listData, setListData] = useState<WorkflowRunModel[]>([]);

  const {
    loading,
    error: loadError,
    run: refreshData,
  } = useRequest(
    () => {
      return listWorkflowRuns({
        status: listFailedOnly ? "failed" : void 0,
        page: 1,
        perPage: 20,
        expand: true,
      });
    },
    {
      refreshDeps: [listFailedOnly],
      onSuccess: (res) => {
        setListData(res.items);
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

  return (
    <>
      <div className="relative">
        <h2 className="text-base">{t("dashboard.recent_workflow_runs")}</h2>
        <Segmented
          className="absolute top-1/2 right-0 -translate-y-1/2"
          options={[
            { value: "all", label: t("dashboard.recent_workflow_runs.filter.all") },
            { value: "failed_only", label: t("dashboard.recent_workflow_runs.filter.failed_only") },
          ]}
          size="medium"
          value={listFailedOnly ? "failed_only" : "all"}
          onChange={(value) => setListFailedOnly(value === "failed_only")}
        />
      </div>
      <DataList<WorkflowRunModel>
        styles={{ header: { paddingTop: "0.75rem", paddingBottom: "0.75rem" } }}
        items={listData}
        empty={
          <Empty
            className="py-24"
            title={loadError ? t("common.text.nodata_failed") : t("dashboard.recent_workflow_runs.text.nodata")}
            description={loadError ? unwrapErrMsg(loadError) : t("dashboard.recent_workflow_runs.text.nodata_description")}
            icon={<IconHistory size={24} />}
            extra={
              loadError ? (
                <Button icon={<IconReload size="1.25em" />} onClick={handleReloadClick}>
                  {t("common.button.reload")}
                </Button>
              ) : (
                <Button icon={<IconExternalLink size="1.25em" />} type="primary" onClick={() => navigate("/workflows")}>
                  {t("dashboard.recent_workflow_runs.actions.goto_workflows.button")}
                </Button>
              )
            }
          />
        }
        loading={loading}
        renderItem={(item, index) => <WorkflowRunListItem item={item} index={index} onClick={() => handleRecordDetailClick(item)} />}
        rowKey="id"
        size="medium"
      />

      <WorkflowRunDetailDrawer
        {...detailDrawerProps}
        afterDataUpdated={(data) => {
          setListData((prev) => prev.map((item) => (item.id === data.id ? { ...item, ...data } : item)));
        }}
      />
    </>
  );
};

const WorkflowRunListItem = ({ item, onClick }: { item: WorkflowRunModel; index: number; onClick?: React.MouseEventHandler }) => {
  const navigate = useNavigate();

  const { t } = useTranslation();

  const responsive = useBrowserResponsive();

  const hasOutputs = useMemo(() => item.outputs && item.outputs.length > 0, [item.outputs]);
  const hasOutputsAsCertificate = useMemo(
    () => hasOutputs && item.outputs!.some((output) => output.type === "ref" && output.value?.split("#")?.at(0) === "certificate"),
    [hasOutputs, item.outputs]
  );

  const handleWorkflowRefClick = () => {
    if (item.expand?.workflowRef) {
      navigate(`/workflows/${item.expand.workflowRef.id}`);
    }
  };

  return (
    <div className="cursor-pointer overflow-hidden" onClick={onClick}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <div className="flex w-full flex-auto flex-wrap items-center gap-x-2 gap-y-1 overflow-hidden sm:flex-3 sm:flex-nowrap md:flex-3">
          <WorkflowStatus.Icon className="size-4 sm:size-5" type="filled" value={item.status} />
          <span className="font-mono">{`#${item.id}`}</span>
          <WorkflowStatus.Tag showIcon={false} value={item.status} />
          {hasOutputs && <Tag color="default" icon={hasOutputsAsCertificate ? <IconCertificate size="1.25em" /> : <IconBox size="1.25em" />} />}
        </div>
        <div className="flex w-full items-center gap-x-2 overflow-hidden sm:flex-2 md:flex-2">
          <IconHierarchy3 size="1.25em" stroke="1.5" />
          <div className="flex-1 truncate text-foreground-muted">
            <Show when={!!item.expand?.workflowRef} fallback={<span className="font-mono">{`#${item.workflowRef}`}</span>}>
              <Button className="p-0!" color="default" variant="link" onClick={handleWorkflowRefClick}>
                <span className="truncate">{item.expand!.workflowRef!.name}</span>
              </Button>
            </Show>
          </div>
        </div>
        <div className="flex w-full items-center gap-x-2 overflow-hidden sm:flex-1 md:flex-2">
          <IconCalendarDue size="1.25em" stroke="1.5" />
          <div className="flex-1 truncate">
            {responsive.sm && !responsive.md ? dayjs().to(dayjs(item.startedAt)) : dayjs(item.startedAt).format("YYYY-MM-DD HH:mm:ss")}
          </div>
        </div>
        <div className="hidden md:block">
          <Tooltip title={t("workflow_run.actions.view.menu")} mouseEnterDelay={1}>
            <Button className="text-foreground-muted hover:text-foreground" icon={<IconBrowserShare size="1.25em" />} variant="text" onClick={onClick} />
          </Tooltip>
        </div>
      </div>
    </div>
  );
};

export default Dashboard;
