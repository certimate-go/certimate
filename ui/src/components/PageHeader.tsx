import { mergeCls } from "@/utils/css";

export interface PageHeaderProps {
  className?: string;
  style?: React.CSSProperties;
  title?: React.ReactNode;
  description?: React.ReactNode;
  extra?: React.ReactNode;
  action?: React.ReactNode;
  wrap?: boolean;
}

/**
 * 基础页面头部组件。
 * @param {PageHeaderProps} props
 * @returns
 */
const PageHeader = ({ className, style, title, description, extra, action, wrap = true }: PageHeaderProps) => {
  return (
    <div className={mergeCls("flex gap-2 sm:gap-4 mb-4", wrap ? "flex-wrap sm:flex-nowrap" : "", className)} style={style}>
      <div className={mergeCls("flex gap-2 sm:gap-4", wrap ? "w-full sm:w-auto sm:flex-1" : "flex-1")}>
        <div className={mergeCls("min-h-10 flex-1", wrap ? "w-full sm:w-auto" : "")}>
          {title && <h1 className="text-2xl/10 font-medium text-foreground/80">{title}</h1>}
          {description && <p className="mt-1 mb-0 text-sm text-foreground-muted/80">{description}</p>}
        </div>
        {extra && <div className="flex gap-2 sm:justify-end sm:gap-4">{extra}</div>}
      </div>
      {action && <div className={mergeCls("flex gap-2 sm:gap-4 sm:justify-end", wrap ? "w-full mt-2 sm:w-auto sm:mt-0" : "")}>{action}</div>}
    </div>
  );
};

export default PageHeader;
