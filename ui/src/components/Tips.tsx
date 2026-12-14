import { IconBulb } from "@tabler/icons-react";
import { Alert } from "antd";

export interface TipsProps {
  className?: string;
  style?: React.CSSProperties;
  children?: React.ReactNode;
}

/**
 * 提示信息组件。
 * @param {TipsProps} props
 * @returns
 */
const Tips = ({ className, style, children }: TipsProps) => {
  return (
    <Alert
      className={className}
      style={style}
      showIcon={false}
      title={
        <div className="flex gap-2">
          <div className="mt-px">
            <IconBulb color="var(--color-info)" size="1.25em" />
          </div>
          <div className="flex-1">{children}</div>
        </div>
      }
      type="info"
    />
  );
};

export default Tips;
