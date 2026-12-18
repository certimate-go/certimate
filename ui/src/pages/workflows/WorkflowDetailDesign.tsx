import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { FlowLayoutDefault } from "@flowgram.ai/fixed-layout-editor";
import { /*IconDeviceFloppy,*/ IconDots /*, IconFileDatabase*/, IconRestore, IconSend2 } from "@tabler/icons-react";
import { useDeepCompareEffect } from "ahooks";
import { Alert, App, Button, Card, Dropdown, Result, Space, theme } from "antd";
import { debounce } from "radash";

import HTMLFragment from "@/components/HTMLFragment";
import Show from "@/components/Show";
import { WorkflowDesigner, type WorkflowDesignerInstance, WorkflowNodeDrawer, WorkflowToolbar } from "@/components/workflow/designer";
// import WorkflowTemplateSaveModal from "@/components/workflow/WorkflowTemplateSaveModal";
// import { type WorkflowGraph } from "@/domain/workflow";
import { useAppSettings, useZustandShallowSelector } from "@/hooks";
import { unwrapErrMsg } from "@/utils/error";

import useWorkflowStore from "./useWorkflowStore";

const WorkflowDetailDesign = () => {
  const { t } = useTranslation();

  const { token: themeToken } = theme.useToken();
  const { message, modal, notification } = App.useApp();

  const { appSettings: globalAppSettings } = useAppSettings();

  const { workflow, ...workflowState } = useWorkflowStore(useZustandShallowSelector(["workflow", "orchestrate", "publish", "rollback"]));

  const designerRef = useRef<WorkflowDesignerInstance>(null);
  const designerPending = useRef(false); // 保存中时阻止刷新画布
  const [designerError, setDesignerError] = useState<unknown>();
  useDeepCompareEffect(() => {
    if (designerRef.current == null || designerRef.current.document.disposed) return;
    if (designerPending.current) return;

    try {
      const graph = workflow.graphDraft ?? { nodes: [] };
      designerRef.current!.document.fromJSON(graph);
      setDesignerError(void 0);
    } catch (err) {
      console.error(err);
      setDesignerError(err);
    }
  }, [workflow.graphDraft]);

  const { drawerProps: designerNodeDrawerProps, ...designerNodeDrawer } = WorkflowNodeDrawer.useDrawer();

  const handleDesignerDocumentChange = debounce({ delay: 300 }, async () => {
    if (designerRef.current == null || designerRef.current.document.disposed) return;

    designerPending.current = true;
    try {
      const graph = designerRef.current!.document.toJSON();
      await workflowState.orchestrate(graph);
    } catch (err) {
      console.error(err);
      notification.error({ title: t("common.text.request_error"), description: unwrapErrMsg(err) });
    } finally {
      designerPending.current = false;
    }
  });

  const handleRollbackClick = () => {
    modal.confirm({
      title: t("workflow.detail.design.actions.rollback.modal.title"),
      content: <HTMLFragment>{t("workflow.detail.design.actions.rollback.modal.content")}</HTMLFragment>,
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

  const handlePublishClick = async () => {
    if (!(await designerRef.current!.validateAllNodes())) {
      message.warning(t("workflow.detail.design.text.uncompleted_design_warning"));
      return;
    }

    modal.confirm({
      title: t("workflow.detail.design.actions.publish.modal.title"),
      content: <HTMLFragment>{t("workflow.detail.design.actions.publish.modal.content")}</HTMLFragment>,
      onOk: async () => {
        try {
          await workflowState.publish();

          message.success(t("common.text.operation_succeeded"));
        } catch (err) {
          console.error(err);
          notification.error({ title: t("common.text.request_error"), description: unwrapErrMsg(err) });
        }
      },
    });
  };

  // const [templateSaveModalOpen, setTemplateSaveModalOpen] = useState(false);
  // const [templateSaveModalMode, setTemplateSaveModalMode] = useState<"create" | "update">("create");

  // const getDesignerGraphSnapshot = (): WorkflowGraph | undefined => {
  //   if (designerRef.current == null || designerRef.current.document.disposed) return workflow.graphDraft;
  //   try {
  //     return designerRef.current.document.toJSON();
  //   } catch (err) {
  //     console.error(err);
  //     return workflow.graphDraft;
  //   }
  // };

  // const handleSaveAsTemplateClick = () => {
  //   setTemplateSaveModalMode("create");
  //   setTemplateSaveModalOpen(true);
  // };

  // const handleUpdateTemplateClick = () => {
  //   setTemplateSaveModalMode("update");
  //   setTemplateSaveModalOpen(true);
  // };

  return (
    <div className="size-full">
      <Card
        className="size-full overflow-hidden"
        styles={{
          body: { position: "relative", height: "100%", padding: 0 },
        }}
      >
        <WorkflowDesigner
          ref={designerRef}
          defaultLayout={
            globalAppSettings.defaultWorkflowLayout === "horizontal"
              ? FlowLayoutDefault.HORIZONTAL_FIXED_LAYOUT
              : globalAppSettings.defaultWorkflowLayout === "vertical"
                ? FlowLayoutDefault.VERTICAL_FIXED_LAYOUT
                : void 0
          }
          onDocumentChange={handleDesignerDocumentChange}
          onNodeClick={(_, node) => designerNodeDrawer.open(node)}
        >
          <div className="absolute top-4 z-10 w-full px-4">
            <div className="container">
              <div className="flex items-center justify-end gap-2 overflow-hidden sm:gap-4">
                <Show when={workflow.hasDraft!}>
                  <div className="flex-1 overflow-hidden">
                    <Alert
                      className="py-1.25"
                      showIcon
                      title={<div className="truncate">{t("workflow.detail.design.text.unpublished_draft_warning")}</div>}
                      type="warning"
                    />
                  </div>
                  <Space.Compact
                    style={{
                      backgroundColor: themeToken.colorBgContainer,
                      borderRadius: themeToken.borderRadius,
                    }}
                  >
                    <Button icon={<IconSend2 size="1em" />} ghost type="primary" onClick={handlePublishClick}>
                      {t("workflow.detail.design.actions.publish.button")}
                    </Button>
                    <Dropdown
                      classNames={{
                        menu: "min-w-[160px]",
                      }}
                      menu={{
                        items: [
                          {
                            key: "rollback",
                            label: t("workflow.detail.design.actions.rollback.button"),
                            icon: <IconRestore size="1.25em" />,
                            onClick: handleRollbackClick,
                          },
                          // TODO: 暂时隐藏工作流模板入口
                          // {
                          //   type: "divider",
                          // },
                          // {
                          //   key: "saveAsTemplate",
                          //   label: t("workflow.detail.design.actions.save_as_template.button"),
                          //   icon: <IconDeviceFloppy size="1.25em" />,
                          //   onClick: handleSaveAsTemplateClick,
                          // },
                          // {
                          //   key: "updateTemplate",
                          //   label: t("workflow.detail.design.actions.update_template.button"),
                          //   icon: <IconFileDatabase size="1.25em" />,
                          //   onClick: handleUpdateTemplateClick,
                          // },
                        ],
                      }}
                      trigger={["click"]}
                    >
                      <Button className="text-foreground-muted hover:text-foreground" icon={<IconDots size="1.25em" />} />
                    </Dropdown>
                  </Space.Compact>
                </Show>
              </div>
            </div>
          </div>

          <div className="absolute bottom-4 z-10 w-full px-4">
            <div className="container">
              <div className="flex justify-end">
                <WorkflowToolbar
                  style={{
                    backgroundColor: themeToken.colorBgContainer,
                    borderRadius: themeToken.borderRadius,
                  }}
                />
              </div>
            </div>
          </div>

          {!!designerError && (
            <div className="absolute top-1/2 left-1/2 z-10 w-full -translate-1/2 px-4">
              <Result status="warning" title="Data corruption!" subTitle={`Error: ${unwrapErrMsg(designerError)}`} />
            </div>
          )}

          <WorkflowNodeDrawer {...designerNodeDrawerProps} />
        </WorkflowDesigner>
      </Card>

      {/* <WorkflowTemplateSaveModal
        getGraph={getDesignerGraphSnapshot}
        mode={templateSaveModalMode}
        open={templateSaveModalOpen}
        onOpenChange={setTemplateSaveModalOpen}
      /> */}
    </div>
  );
};

export default WorkflowDetailDesign;
