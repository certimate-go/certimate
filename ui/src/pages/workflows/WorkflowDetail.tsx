import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Navigate, Outlet, useLocation, useNavigate, useParams } from "react-router-dom";
import {
  IconDotsVertical,
  IconHierarchy3,
  IconHistory,
  IconPencilRuler,
  IconPlayerPlay,
  IconReload,
  IconRestore,
  IconSend2,
  IconToggleLeft,
  IconToggleRight,
  IconTransferIn,
  IconTransferOut,
  IconWriting,
} from "@tabler/icons-react";
import { useSize } from "ahooks";
import { App, Badge, Button, Dropdown, Form, Input, type InputRef, Segmented, Skeleton, Spin } from "antd";
import { createSchemaFieldRule } from "antd-zod";
import { z } from "zod";

import { startRun as startWorkflowRun } from "@/api/workflows";
import Empty from "@/components/Empty";
import ModalForm from "@/components/ModalForm";
import PageHeader from "@/components/PageHeader";
import Show from "@/components/Show";
import WorkflowGraphExportDrawer from "@/components/workflow/WorkflowGraphExportDrawer";
import WorkflowGraphImportDrawer from "@/components/workflow/WorkflowGraphImportDrawer";
import type { WorkflowGraph } from "@/domain/workflow";
import { useAntdForm, useZustandShallowSelector } from "@/hooks";
import { unwrapErrMsg } from "@/utils/error";

import useWorkflowStore from "./useWorkflowStore";

const WorkflowDetail = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const subpath = location.pathname.split("/")[3];

  const { t } = useTranslation();

  const { message, modal, notification } = App.useApp();

  const headerElRef = useRef<HTMLDivElement>(null);
  const headerElSize = useSize(headerElRef);

  const { id: workflowId } = useParams();

  const { workflow, loading, loadedAtOnce, ...workflowState } = useWorkflowStore(
    useZustandShallowSelector(["workflow", "loading", "loadedAtOnce", "init", "destroy", "setName", "setDescription", "setEnabled", "orchestrate", "rollback"])
  );

  useEffect(() => {
    Promise.try(() => workflowState.init(workflowId!)).catch((err) => {
      console.error(err);
      notification.error({ title: t("common.text.request_error"), description: unwrapErrMsg(err) });
    });

    return () => {
      workflowState.destroy();
    };
  }, [workflowId]);

  const tabs = [
    ["design", "workflow.detail.design.tab", <IconPencilRuler size="1em" />],
    ["runs", "workflow.detail.runs.tab", <IconHistory size="1em" />],
  ] satisfies [string, string, React.ReactElement<unknown>][];
  const [tabValue, setTabValue] = useState<string>(subpath);

  const isAllowExecute = !!workflow.hasContent;
  const isAllowPublish = !!workflow.hasDraft;
  const isAllowRollback = !!workflow.hasContent && !!workflow.hasDraft;

  const [editNameModalOpen, setEditNameModalOpen] = useState(false);
  const [editDescriptionModalOpen, setEditDescriptionModalOpen] = useState(false);

  const { drawerProps: graphImportDrawerProps, ...graphImportDrawer } = WorkflowGraphImportDrawer.useDrawer();
  const { drawerProps: graphExportDrawerProps, ...graphExportDrawer } = WorkflowGraphExportDrawer.useDrawer();

  const handleTabChange = (value: string) => {
    setTabValue(value);
    navigate(`/workflows/${workflowId}/${value}`);
  };

  const handleReloadClick = () => {
    workflowState.init(workflowId!);
  };

  const handleExecuteClick = () => {
    const { promise, resolve } = Promise.withResolvers();
    if (workflow.hasDraft) {
      modal.confirm({
        title: t("workflow.detail.actions.execute.modal.title"),
        content: <div dangerouslySetInnerHTML={{ __html: t("workflow.detail.actions.execute.modal.content") }} />,
        onOk: () => resolve(void 0),
      });
    } else {
      resolve(void 0);
    }

    promise.then(async () => {
      try {
        await startWorkflowRun(workflow.id);

        message.info(t("workflow.text.running_prompt"));
      } catch (err) {
        console.error(err);
        message.warning(t("common.text.operation_failed"));
      }
    });
  };

  const handleEnabledToggleClick = async () => {
    try {
      if (!workflow.enabled && !workflow.graphContent) {
        message.warning(t("workflow.text.unpublished_warning"));
        return;
      }

      await workflowState.setEnabled(!workflow.enabled);
    } catch (err) {
      console.error(err);
      notification.error({ title: t("common.text.request_error"), description: unwrapErrMsg(err) });
    }
  };

  const handlePublishClick = () => {
    modal.confirm({
      title: t("workflow.detail.actions.publish.modal.title"),
      content: <div dangerouslySetInnerHTML={{ __html: t("workflow.detail.actions.publish.modal.content") }} />,
      onOk: () => {
        handleTabChange("design");
      },
    });
  };

  const handleRollbackClick = () => {
    modal.confirm({
      title: t("workflow.detail.actions.rollback.modal.title"),
      content: <div dangerouslySetInnerHTML={{ __html: t("workflow.detail.actions.rollback.modal.content") }} />,
      onOk: async () => {
        try {
          await workflowState.rollback();

          message.success(t("common.text.operation_succeeded"));
        } catch (err) {
          console.error(err);
          notification.error({ title: t("common.text.request_error"), description: unwrapErrMsg(err) });
        }
      },
    });
  };

  const handleImportClick = async () => {
    graphImportDrawer.open();
  };

  const handleImportSubmit = async (graph: WorkflowGraph) => {
    const loadingKey = Math.random().toString(36).substring(0, 8);
    message.loading({ key: loadingKey, content: t("common.text.saving"), duration: 0 });

    try {
      await workflowState.orchestrate(graph);

      message.destroy(loadingKey);
      message.success(t("common.text.operation_succeeded"));
    } catch (err) {
      console.error(err);
      message.destroy(loadingKey);
      notification.error({ title: t("common.text.request_error"), description: unwrapErrMsg(err) });
    }
  };

  const handleExportClick = () => {
    graphExportDrawer.open({ data: workflow.graphDraft! });
  };

  if (!subpath) {
    return <Navigate to={`/workflows/${workflowId}/design`} replace />;
  }

  return (
    <div className="size-full px-6 py-4">
      <div className="flex size-full flex-col">
        <div className="relative container" ref={headerElRef}>
          <PageHeader
            title={!loading ? workflow.name || "\u00A0" : <Spin spinning />}
            description={!loading ? workflow.description || "\u00A0" : "\u00A0"}
            extra={{
              primary: (
                <div className="flex-1">
                  <Segmented
                    className="w-full shadow-sm sm:w-auto"
                    classNames={{
                      item: "sm:px-2 w-full sm:w-auto",
                      label: "text-sm! leading-[36px]",
                    }}
                    options={tabs.map(([key, label, icon]) => ({
                      value: key,
                      label: t(label),
                      icon: (
                        <span className="anticon scale-125" role="img">
                          {icon}
                        </span>
                      ),
                    }))}
                    size="large"
                    value={tabValue}
                    onChange={handleTabChange}
                  />
                </div>
              ),
              secondary: (
                <Dropdown
                  classNames={{
                    menu: "min-w-[160px]",
                  }}
                  menu={{
                    items: [
                      {
                        key: "edit_name",
                        label: t("workflow.detail.actions.edit_name.menu"),
                        icon: <IconWriting size="1.25em" />,
                        onClick: () => setEditNameModalOpen(true),
                      },
                      {
                        key: "edit_description",
                        label: t("workflow.detail.actions.edit_description.menu"),
                        icon: <IconWriting size="1.25em" />,
                        onClick: () => setEditDescriptionModalOpen(true),
                      },
                      {
                        key: workflow.enabled ? "disable" : "enable",
                        label: workflow.enabled ? t("workflow.detail.actions.disable.menu") : t("workflow.detail.actions.enable.menu"),
                        icon: workflow.enabled ? <IconToggleLeft size="1.25em" /> : <IconToggleRight size="1.25em" />,
                        onClick: handleEnabledToggleClick,
                      },
                      {
                        key: "execute",
                        label: t("workflow.detail.actions.execute.menu"),
                        disabled: !isAllowExecute,
                        icon: <IconPlayerPlay size="1.25em" />,
                        onClick: handleExecuteClick,
                      },
                      {
                        type: "divider",
                      },
                      {
                        key: "publish",
                        label: <span style={{ color: !isAllowPublish ? void 0 : "var(--color-warning)" }}>{t("workflow.detail.actions.publish.menu")}</span>,
                        disabled: !isAllowPublish,
                        icon: <IconSend2 color={!isAllowPublish ? void 0 : "var(--color-warning)"} size="1.25em" />,
                        onClick: handlePublishClick,
                      },
                      {
                        key: "rollback",
                        label: <span style={{ color: !isAllowRollback ? void 0 : "var(--color-warning)" }}>{t("workflow.detail.actions.rollback.menu")}</span>,
                        disabled: !isAllowRollback,
                        icon: <IconRestore color={!isAllowRollback ? void 0 : "var(--color-warning)"} size="1.25em" />,
                        onClick: handleRollbackClick,
                      },
                      {
                        type: "divider",
                      },
                      {
                        key: "import",
                        label: t("workflow.detail.actions.import.menu"),
                        icon: <IconTransferIn size="1.25em" />,
                        onClick: handleImportClick,
                      },
                      {
                        key: "export",
                        label: t("workflow.detail.actions.export.menu"),
                        icon: <IconTransferOut size="1.25em" />,
                        onClick: handleExportClick,
                      },
                    ],
                  }}
                  trigger={["click"]}
                >
                  <Badge dot={workflow.hasDraft} status="warning">
                    <Button className="flex-1 sm:flex-none" disabled={!loadedAtOnce} icon={<IconDotsVertical size="1.25em" stroke="1.5" />} size="large" />
                  </Badge>
                </Dropdown>
              ),
              reverse: true,
            }}
          />
        </div>

        <div
          className="flex-1 pt-0"
          style={{
            minHeight: `calc(max(360px, 100% - ${headerElSize?.height ?? 0}px))`,
          }}
        >
          <Show
            when={loadedAtOnce}
            fallback={
              <div className="container">
                {loading ? (
                  <Skeleton active />
                ) : (
                  <Empty
                    className="py-24"
                    title={t("common.text.nodata_failed")}
                    description={unwrapErrMsg("There are some problems with your operation.")}
                    icon={<IconHierarchy3 size={24} />}
                    extra={
                      <Button className="text-inherit" icon={<IconReload size="1.25em" />} onClick={handleReloadClick}>
                        {t("common.button.reload")}
                      </Button>
                    }
                  />
                )}
              </div>
            }
          >
            <Outlet />
          </Show>
        </div>

        <WorkflowDetailEditNameModal open={editNameModalOpen} onOpenChange={(open) => setEditNameModalOpen(open)} />
        <WorkflowDetailEditDescriptionModal open={editDescriptionModalOpen} onOpenChange={(open) => setEditDescriptionModalOpen(open)} />

        <WorkflowGraphImportDrawer {...graphImportDrawerProps} onSubmit={handleImportSubmit} />
        <WorkflowGraphExportDrawer {...graphExportDrawerProps} />
      </div>
    </div>
  );
};

const WorkflowDetailEditNameModal = ({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) => {
  const { t } = useTranslation();

  const { workflow, ...workflowState } = useWorkflowStore(useZustandShallowSelector(["workflow", "setName"]));

  const inputRef = useRef<InputRef>(null);
  useEffect(() => {
    if (open) {
      setTimeout(() => {
        inputRef.current?.focus();
        inputRef.current?.select();
      }, 0);
    }
  }, [open]);

  const afterClose = () => {
    formInst.resetFields();
  };

  const formSchema = z.object({
    name: z.string().nonempty(),
  });
  const formRule = createSchemaFieldRule(formSchema);
  const { form: formInst, formProps } = useAntdForm<z.infer<typeof formSchema>>({
    name: "viewWorkflowDetail_InternalModalForm_" + workflow.id,
    initialValues: {
      name: workflow.name,
    },
  });

  const handleFormFinish = async (values: z.infer<typeof formSchema>) => {
    workflowState.setName(values.name.trim() || workflow.name);
    onOpenChange?.(false);
  };

  return (
    <ModalForm
      {...formProps}
      clearOnDestroy
      form={formInst}
      layout="vertical"
      modalProps={{
        afterOpenChange: (open) => !open && afterClose?.(),
        destroyOnHidden: true,
      }}
      okText={t("common.button.save")}
      open={open}
      preserve={false}
      title={t("workflow.detail.actions.edit_name.modal.title")}
      validateTrigger="onSubmit"
      onFinish={handleFormFinish}
      onOpenChange={onOpenChange}
    >
      <Form.Item name="name" rules={[formRule]}>
        <Input ref={inputRef} maxLength={100} placeholder={t("workflow.detail.actions.edit_name.form.name.placeholder")} />
      </Form.Item>
    </ModalForm>
  );
};

const WorkflowDetailEditDescriptionModal = ({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) => {
  const { t } = useTranslation();

  const { workflow, ...workflowState } = useWorkflowStore(useZustandShallowSelector(["workflow", "setDescription"]));

  const inputRef = useRef<InputRef>(null);
  useEffect(() => {
    if (open) {
      setTimeout(() => {
        inputRef.current?.focus();
        inputRef.current?.select();
      }, 0);
    }
  }, [open]);

  const afterClose = () => {
    formInst.resetFields();
  };

  const formSchema = z.object({
    description: z.string().nullish(),
  });
  const formRule = createSchemaFieldRule(formSchema);
  const { form: formInst, formProps } = useAntdForm<z.infer<typeof formSchema>>({
    name: "viewWorkflowDetail_InternalModalForm_" + workflow.id,
    initialValues: {
      description: workflow.description,
    },
  });

  const handleFormFinish = async (values: z.infer<typeof formSchema>) => {
    workflowState.setDescription(values.description?.trim() || "");
    onOpenChange?.(false);
  };

  return (
    <ModalForm
      {...formProps}
      clearOnDestroy
      form={formInst}
      layout="vertical"
      modalProps={{
        afterOpenChange: (open) => !open && afterClose?.(),
        destroyOnHidden: true,
      }}
      okText={t("common.button.save")}
      open={open}
      preserve={false}
      title={t("workflow.detail.actions.edit_description.modal.title")}
      validateTrigger="onSubmit"
      onFinish={handleFormFinish}
      onOpenChange={onOpenChange}
    >
      <Form.Item name="description" rules={[formRule]}>
        <Input ref={inputRef} maxLength={100} placeholder={t("workflow.detail.actions.edit_description.form.description.placeholder")} />
      </Form.Item>
    </ModalForm>
  );
};

export default WorkflowDetail;
