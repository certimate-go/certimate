import { useContext } from "react";
import { useTranslation } from "react-i18next";
import { type FlowNodeEntity } from "@flowgram.ai/fixed-layout-editor";
import { Form } from "antd";

import { type WorkflowNodeConfigForBizDeploy } from "@/domain/workflow";

import { TemplateContext } from "./_context";
import { NodeConfigDrawer } from "./_shared";
import BizDeployNodeConfigForm from "./BizDeployNodeConfigForm";
import { NodeType } from "../nodes/typings";

export interface BizDeployNodeConfigDrawerProps {
  afterClose?: () => void;
  loading?: boolean;
  node: FlowNodeEntity;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

const BizDeployNodeConfigDrawer = ({ node, ...props }: BizDeployNodeConfigDrawerProps) => {
  if (node.flowNodeType !== NodeType.BizDeploy) {
    console.warn(`[certimate] current workflow node type is not: ${NodeType.BizDeploy}`);
  }

  const { i18n } = useTranslation();

  const [formInst] = Form.useForm();

  const template = useContext(TemplateContext);
  const fieldProvider = Form.useWatch<WorkflowNodeConfigForBizDeploy["provider"]>("provider", { form: formInst, preserve: true });

  return (
    <NodeConfigDrawer
      anchor={template || fieldProvider ? { items: BizDeployNodeConfigForm.getAnchorItems({ i18n }) } : false}
      footer={template || fieldProvider ? void 0 : false}
      form={formInst}
      node={node}
      {...props}
    >
      <BizDeployNodeConfigForm form={formInst} node={node} />
    </NodeConfigDrawer>
  );
};

export default BizDeployNodeConfigDrawer;
