import { startTransition, useState } from "react";
import { type FlowNodeEntity } from "@flowgram.ai/fixed-layout-editor";
import { useControllableValue } from "ahooks";

import Show from "@/components/Show";
import { useTriggerElement } from "@/hooks";

import BizApplyNodeConfigDrawer from "./forms/BizApplyNodeConfigDrawer";
import BizDeployNodeConfigDrawer from "./forms/BizDeployNodeConfigDrawer";
import BizMonitorNodeConfigDrawer from "./forms/BizMonitorNodeConfigDrawer";
import BizNotifyNodeConfigDrawer from "./forms/BizNotifyNodeConfigDrawer";
import BizPurgeNodeConfigDrawer from "./forms/BizPurgeNodeConfigDrawer";
import BizUploadNodeConfigDrawer from "./forms/BizUploadNodeConfigDrawer";
import BranchBlockNodeConfigDrawer from "./forms/BranchBlockNodeConfigDrawer";
import DelayNodeConfigDrawer from "./forms/DelayNodeConfigDrawer";
import StartNodeConfigDrawer from "./forms/StartNodeConfigDrawer";
import { NodeType } from "./nodes/typings";

export interface NodeDrawerProps {
  afterClose?: () => void;
  children?: React.ReactNode;
  loading?: boolean;
  node?: FlowNodeEntity;
  open?: boolean;
  popupTrigger?: React.ReactNode;
  onOpenChange?: (open: boolean) => void;
}

const NodeDrawer = ({ node, popupTrigger, ...props }: NodeDrawerProps) => {
  const [open, setOpen] = useControllableValue<boolean>(props, {
    valuePropName: "open",
    defaultValuePropName: "defaultOpen",
    trigger: "onOpenChange",
  });

  const popupTriggerEl = useTriggerElement(popupTrigger, { onClick: () => setOpen(true) });

  const drawerProps = {
    ...props,
    node: node!,
    open: open,
    onOpenChange: (open: boolean) => {
      setOpen(open);
    },
  };

  return (
    <>
      {popupTriggerEl}

      <Show>
        <Show.Case when={node?.flowNodeType === NodeType.Start}>
          <StartNodeConfigDrawer {...drawerProps} />
        </Show.Case>
        <Show.Case when={node?.flowNodeType === NodeType.Delay}>
          <DelayNodeConfigDrawer {...drawerProps} />
        </Show.Case>
        <Show.Case when={node?.flowNodeType === NodeType.BranchBlock}>
          <BranchBlockNodeConfigDrawer {...drawerProps} />
        </Show.Case>
        <Show.Case when={node?.flowNodeType === NodeType.BizApply}>
          <BizApplyNodeConfigDrawer {...drawerProps} />
        </Show.Case>
        <Show.Case when={node?.flowNodeType === NodeType.BizUpload}>
          <BizUploadNodeConfigDrawer {...drawerProps} />
        </Show.Case>
        <Show.Case when={node?.flowNodeType === NodeType.BizMonitor}>
          <BizMonitorNodeConfigDrawer {...drawerProps} />
        </Show.Case>
        <Show.Case when={node?.flowNodeType === NodeType.BizDeploy}>
          <BizDeployNodeConfigDrawer {...drawerProps} />
        </Show.Case>
        <Show.Case when={node?.flowNodeType === NodeType.BizPurge}>
          <BizPurgeNodeConfigDrawer {...drawerProps} />
        </Show.Case>
        <Show.Case when={node?.flowNodeType === NodeType.BizNotify}>
          <BizNotifyNodeConfigDrawer {...drawerProps} />
        </Show.Case>
        <Show.Default>
          <></>
        </Show.Default>
      </Show>
    </>
  );
};

const useDrawer = () => {
  type NodeDrawerDataType = NodeDrawerProps["node"];
  const [node, setNode] = useState<NodeDrawerDataType>();
  const [open, setOpen] = useState(false);

  const onOpenChange = (open: boolean) => {
    setOpen(open);
  };

  return {
    drawerProps: {
      afterClose: () => {
        startTransition(() => {
          if (!open) {
            setNode(void 0);
          }
        });
      },
      node,
      open,
      onOpenChange,
    },

    open: (node: NonNullable<NodeDrawerDataType>) => {
      setNode(node);
      setOpen(true);
    },
    close: () => {
      setOpen(false);
    },
  };
};

const _default = Object.assign(NodeDrawer, {
  useDrawer,
});

export default _default;
