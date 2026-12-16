import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { IconDownload } from "@tabler/icons-react";
import { useControllableValue } from "ahooks";
import { Button, Drawer, Tooltip } from "antd";

import CopyButton from "@/components/CopyButton";
import Tips from "@/components/Tips";
import { type WorkflowGraph, serializeGraph } from "@/domain/workflow";
import { useAntdDrawerWithData, useTriggerElement } from "@/hooks";
import { saveFileAsText } from "@/utils/file";

import WorkflowGraphSnippet, { type WorkflowGraphFormatType } from "./WorkflowGraphSnippet";

export interface WorkflowGraphExportDrawerProps {
  afterClose?: () => void;
  data?: WorkflowGraph;
  loading?: boolean;
  open?: boolean;
  popupTrigger?: React.ReactNode;
  title?: React.ReactNode;
  onOpenChange?: (open: boolean) => void;
}

const WorkflowGraphExportDrawer = ({ afterClose, data = { nodes: [] }, loading, title, popupTrigger, ...props }: WorkflowGraphExportDrawerProps) => {
  const { t } = useTranslation();

  const [open, setOpen] = useControllableValue({
    defaultValue: false,
    value: props.open,
    onChange: props.onOpenChange,
  });

  const popupTriggerEl = useTriggerElement(popupTrigger, { onClick: () => setOpen(true) });

  const [format, setFormat] = useState<WorkflowGraphFormatType>("yaml");
  const content = useMemo(() => serializeGraph(data, format), [data, format]);

  const handleDownloadClick = () => {
    saveFileAsText(content!, { filename: `certimate_workflow_graph.${format}` });
  };

  return (
    <>
      {popupTriggerEl}
      <Drawer
        afterOpenChange={(open) => !open && afterClose?.()}
        autoFocus
        destroyOnHidden
        open={open}
        loading={loading}
        placement="right"
        size="large"
        title={title ?? t("workflow.detail.actions.export.modal.title")}
        onClose={() => setOpen(false)}
      >
        <div className="flex size-full flex-col gap-4">
          <Tips>{t("workflow.detail.actions.export.modal.tips")}</Tips>
          <WorkflowGraphSnippet
            className="min-h-[160px] flex-1 scrollbar-thin overflow-auto"
            extra={
              <div className="flex items-center">
                <Tooltip title={t("common.button.download")}>
                  <Button
                    className="text-foreground-muted hover:text-foreground"
                    icon={<IconDownload size="1.25em" />}
                    type="text"
                    onClick={handleDownloadClick}
                  />
                </Tooltip>
                <Tooltip title={t("common.button.copy")}>
                  <CopyButton
                    className="text-foreground-muted hover:text-foreground"
                    classNames={{
                      root: "text-xs!",
                    }}
                    showText={false}
                    type="text"
                    value={content!}
                  />
                </Tooltip>
              </div>
            }
            content={content}
            format={format}
            readOnly
            onFormatChange={(format) => setFormat(format)}
          />
        </div>
      </Drawer>
    </>
  );
};

WorkflowGraphExportDrawer.useDrawer = () => {
  return useAntdDrawerWithData<WorkflowGraph, WorkflowGraphExportDrawerProps>();
};

export default WorkflowGraphExportDrawer;
