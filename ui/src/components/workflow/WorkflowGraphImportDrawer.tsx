import { useState } from "react";
import { useTranslation } from "react-i18next";
import { IconFileImport } from "@tabler/icons-react";
import { useControllableValue } from "ahooks";
import { Alert, Button, Drawer, Flex, Tooltip, Upload } from "antd";

import { type WorkflowGraph, validateGraph } from "@/domain/workflow";
import { useAntdDrawer, useTriggerElement } from "@/hooks";
import { readFileAsText } from "@/utils/file";

import WorkflowGraphSnippet, { type WorkflowGraphFormatType } from "./WorkflowGraphSnippet";

export interface WorkflowGraphImportDrawerProps {
  open?: boolean;
  popupTrigger?: React.ReactNode;
  title?: React.ReactNode;
  onCancel?: () => void;
  onOpenChange?: (open: boolean) => void;
  onSubmit?: (graph: WorkflowGraph) => unknown | Promise<unknown>;
}

const WorkflowGraphImportDrawer = ({ title, popupTrigger, onSubmit, ...props }: WorkflowGraphImportDrawerProps) => {
  const { i18n, t } = useTranslation();

  const [open, setOpen] = useControllableValue({
    defaultValue: false,
    value: props.open,
    onChange: props.onOpenChange,
  });

  const popupTriggerEl = useTriggerElement(popupTrigger, { onClick: () => setOpen(true) });

  const [format, setFormat] = useState<WorkflowGraphFormatType>("yaml");
  const [content, setContent] = useState<string>();
  const [errors, setErrors] = useState<string[]>();
  const [pending, setPending] = useState(false);

  const handleOkClick = async () => {
    setPending(true);
    setErrors(void 0);

    try {
      const result = validateGraph(content!, format, { i18n });
      if ("errors" in result) {
        const MAX_ISSUES = 5;
        setErrors(result.errors.slice(0, MAX_ISSUES));
        return;
      }

      await onSubmit?.(result.graph);
      setOpen(false);
    } finally {
      setPending(false);
    }
  };

  const handleCancelClick = () => {
    setOpen(false);
  };

  return (
    <>
      {popupTriggerEl}
      <Drawer
        afterOpenChange={(open) => !open && (setContent(void 0), setErrors(void 0), setPending(false))}
        autoFocus
        destroyOnHidden
        footer={
          <Flex className="flex-1" align="center" justify="end" gap="small">
            <Button disabled={pending} onClick={handleCancelClick}>
              {t("common.button.cancel")}
            </Button>
            <Button disabled={!content?.trim()} loading={pending} type="primary" onClick={handleOkClick}>
              {t("common.button.save")}
            </Button>
          </Flex>
        }
        open={open}
        placement="right"
        size="large"
        title={title ?? t("workflow.detail.actions.import.modal.title")}
        onClose={() => setOpen(false)}
      >
        <div className="flex size-full flex-col gap-4">
          <WorkflowGraphSnippet
            className="min-h-[160px] flex-1 scrollbar-thin overflow-auto"
            extra={
              <div className="flex items-center">
                <Tooltip title={t("common.button.select_file")}>
                  <Upload
                    accept={format === "json" ? ".json" : format === "yaml" ? ".yaml,.yml" : ".json,.yaml,.yml"}
                    beforeUpload={(file) => {
                      readFileAsText(file).then((text) => setContent(text));
                      return false;
                    }}
                    showUploadList={false}
                  >
                    <Button className="text-foreground-muted hover:text-foreground" icon={<IconFileImport size="1.25em" />} type="text" />
                  </Upload>
                </Tooltip>
              </div>
            }
            content={content}
            format={format}
            onContentChange={(content) => {
              setContent(content);
              setErrors(void 0);
            }}
            onFormatChange={(format) => {
              setFormat(format);
              setContent(void 0);
              setErrors(void 0);
            }}
          />
          {errors && (
            <Alert
              title={
                errors.length > 1 ? (
                  <ul className="mb-0">
                    {errors.map((error, index) => (
                      <li key={index}>{error}</li>
                    ))}
                  </ul>
                ) : (
                  errors.join()
                )
              }
              type="error"
            />
          )}
        </div>
      </Drawer>
    </>
  );
};

WorkflowGraphImportDrawer.useDrawer = () => {
  return useAntdDrawer();
};

export default WorkflowGraphImportDrawer;
