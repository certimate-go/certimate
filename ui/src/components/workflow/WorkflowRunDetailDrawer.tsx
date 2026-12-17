import { useControllableValue } from "ahooks";
import { Drawer } from "antd";

import Show from "@/components/Show";
import { type WorkflowRunModel } from "@/domain/workflowRun";
import { useAntdDrawerWithData, useTriggerElement } from "@/hooks";

import WorkflowRunDetail from "./WorkflowRunDetail";

export interface WorkflowRunDetailDrawerProps {
  afterClose?: () => void;
  data?: WorkflowRunModel;
  loading?: boolean;
  open?: boolean;
  popupTrigger?: React.ReactNode;
  onOpenChange?: (open: boolean) => void;
}

const WorkflowRunDetailDrawer = ({ afterClose, data, loading, popupTrigger, ...props }: WorkflowRunDetailDrawerProps) => {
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
          <WorkflowRunDetail data={data!} />
        </Show>
      </Drawer>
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
