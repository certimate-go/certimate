import { IconBulb } from "@tabler/icons-react";
import { Alert, Typography } from "antd";

export interface TipsProps {
  className?: string;
  style?: React.CSSProperties;
  message: React.ReactNode;
}

/**
 * 提示信息组件。
 * @param {TipsProps} props
 * @returns
 */
const Tips = ({ className, style, message }: TipsProps) => {
  return (
    <Alert
      className={className}
      style={style}
      showIcon={false}
      title={
        <div className="flex gap-2">
          <div className="mt-px">
            <IconBulb color="var(--color-info)" size={18} />
          </div>
          <div style={{ flex: 1 }}>
            <Typography.Text>{message}</Typography.Text>
          </div>
        </div>
      }
      type="info"
    />
  );
};

export default Tips;
