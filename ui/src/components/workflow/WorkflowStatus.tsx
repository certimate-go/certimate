import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import {
  IconCancel,
  IconCircleCheck,
  IconCircleCheckFilled,
  IconCircleDashed,
  IconCircleX,
  IconCircleXFilled,
  IconClock,
  IconClockFilled,
  IconLoader3,
} from "@tabler/icons-react";
import { Tag, type TagProps, theme } from "antd";

import { WORKFLOW_RUN_STATUSES, type WorkflorRunStatusType } from "@/domain/workflowRun";
import { mergeCls } from "@/utils/css";

const useColor = (value: WorkflorRunStatusType | string, defaultColor?: string | false) => {
  const { token: themeToken } = theme.useToken();

  switch (value) {
    case WORKFLOW_RUN_STATUSES.PENDING:
      if (defaultColor == null || !defaultColor) {
        return themeToken.colorTextSecondary;
      }
      break;
    case WORKFLOW_RUN_STATUSES.PROCESSING:
      if (defaultColor == null || !defaultColor) {
        return themeToken.colorInfo;
      }
      break;
    case WORKFLOW_RUN_STATUSES.SUCCEEDED:
      if (defaultColor == null || !defaultColor) {
        return themeToken.colorSuccess;
      }
      break;
    case WORKFLOW_RUN_STATUSES.FAILED:
      if (defaultColor == null || !defaultColor) {
        return themeToken.colorError;
      }
      break;
    case WORKFLOW_RUN_STATUSES.CANCELED:
      if (defaultColor == null || !defaultColor) {
        return themeToken.colorWarning;
      }
      break;
    default:
      if (defaultColor == null || !defaultColor) {
        return themeToken.colorTextSecondary;
      }
      break;
  }

  return defaultColor;
};

export interface WorkflowStatusProps {
  className?: string;
  style?: React.CSSProperties;
  children?: React.ReactNode;
  color?: string | false;
  showIcon?: boolean | WorkflowStatusShowIconConfig;
  value: WorkflorRunStatusType | string;
}

export type WorkflowStatusShowIconConfig = {
  animated?: boolean;
  size?: WorkflowStatusIconProps["size"];
  type?: WorkflowStatusIconProps["type"];
};

const WorkflowStatus = ({ className, style, children, showIcon = true, value, ...props }: WorkflowStatusProps) => {
  const { t } = useTranslation();

  const color = useColor(value, props.color);

  const iconConfigObj = useMemo(() => (typeof showIcon === "boolean" ? {} : showIcon || {}), [showIcon]);
  const iconProps = {
    animated: iconConfigObj.animated,
    color: color,
    size: iconConfigObj.size,
    type: iconConfigObj.type,
    value: value,
  };

  switch (value) {
    case WORKFLOW_RUN_STATUSES.PENDING:
    case WORKFLOW_RUN_STATUSES.PROCESSING:
    case WORKFLOW_RUN_STATUSES.SUCCEEDED:
    case WORKFLOW_RUN_STATUSES.FAILED:
    case WORKFLOW_RUN_STATUSES.CANCELED:
      return (
        <div className={className} style={style}>
          <div className="flex items-center gap-2">
            {showIcon && <WorkflowStatusIcon {...iconProps} />}
            {children ?? <span style={{ color: color }}>{t(`workflow_run.props.status.${value.toLowerCase()}`)}</span>}
          </div>
        </div>
      );
    default:
      return (
        <div className={className} style={style}>
          <div className="flex items-center gap-2">{children}</div>
        </div>
      );
  }
};

export interface WorkflowStatusIconProps {
  className?: string;
  style?: React.CSSProperties;
  animated?: boolean;
  color?: string | false;
  size?: number | string;
  type?: "filled" | "outlined";
  value: WorkflorRunStatusType | string;
}

const WorkflowStatusIcon = ({ className, style, animated = true, size = "1.25em", type = "outlined", value, ...props }: WorkflowStatusIconProps) => {
  const color = useColor(value, props.color);

  switch (value) {
    case WORKFLOW_RUN_STATUSES.PENDING:
      return (
        <span className={mergeCls("anticon", className)} style={style} role="img">
          {type === "filled" ? <IconClockFilled color={color} size={size} /> : <IconClock color={color} size={size} />}
        </span>
      );
    case WORKFLOW_RUN_STATUSES.PROCESSING:
      return (
        <span className={mergeCls("anticon", { ["animate-spin"]: animated }, className)} style={style} role="img">
          <IconLoader3 color={color} size={size} />
        </span>
      );
    case WORKFLOW_RUN_STATUSES.SUCCEEDED:
      return (
        <span className={mergeCls("anticon", className)} style={style} role="img">
          {type === "filled" ? <IconCircleCheckFilled color={color} size={size} /> : <IconCircleCheck color={color} size={size} />}
        </span>
      );
    case WORKFLOW_RUN_STATUSES.FAILED:
      return (
        <span className={mergeCls("anticon", className)} style={style} role="img">
          {type === "filled" ? <IconCircleXFilled color={color} size={size} /> : <IconCircleX color={color} size={size} />}
        </span>
      );
    case WORKFLOW_RUN_STATUSES.CANCELED:
      return (
        <span className={mergeCls("anticon", className)} style={style} role="img">
          <IconCancel color={color} size={size} />
        </span>
      );
    default:
      return (
        <span className={mergeCls("anticon", className)} style={style} role="img">
          <IconCircleDashed color={color} size={size} />
        </span>
      );
  }
};

export interface WorkflowStatusTagProps {
  className?: string;
  style?: React.CSSProperties;
  color?: string | false;
  showIcon?: boolean | WorkflowStatusShowIconConfig;
  value: WorkflorRunStatusType | string;
  variant?: TagProps["variant"];
}

const WorkflowStatusTag = ({ className, style, showIcon = true, value, variant, ...props }: WorkflowStatusTagProps) => {
  const { i18n, t } = useTranslation();

  const color = useColor(value, props.color);

  const iconConfigObj = useMemo(() => (typeof showIcon === "boolean" ? {} : showIcon || {}), [showIcon]);
  const iconProps = {
    animated: iconConfigObj.animated,
    color: color,
    size: iconConfigObj.size,
    type: iconConfigObj.type,
    value: value,
  };

  switch (value) {
    case WORKFLOW_RUN_STATUSES.PENDING:
    case WORKFLOW_RUN_STATUSES.PROCESSING:
    case WORKFLOW_RUN_STATUSES.SUCCEEDED:
    case WORKFLOW_RUN_STATUSES.FAILED:
    case WORKFLOW_RUN_STATUSES.CANCELED:
      return (
        <Tag className={className} style={style} color={color} icon={showIcon ? <WorkflowStatusIcon {...iconProps} /> : void 0} variant={variant}>
          {t(`workflow_run.props.status.${value.toLowerCase()}`)}
        </Tag>
      );
    default:
      return (
        <Tag className={className} style={style} variant={variant}>
          {i18n.exists(`workflow_run.props.status.${value.toLowerCase()}`) ? t(`workflow_run.props.status.${value.toLowerCase()}`) : value}
        </Tag>
      );
  }
};

const _default = Object.assign(WorkflowStatus, {
  Icon: WorkflowStatusIcon,
  Tag: WorkflowStatusTag,
});

export default _default;
