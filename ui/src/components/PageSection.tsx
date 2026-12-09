import { Card } from "antd";

import { mergeCls } from "@/utils/css";

export interface PageSectionProps {
  className?: string;
  style?: React.CSSProperties;
  children?: React.ReactNode;
}

/**
 * 基础页面区块组件。
 * @param {PageSectionProps} props
 * @returns
 */
const PageSection = ({ className, style, children }: PageSectionProps) => {
  return (
    <section className={className} style={style}>
      {children}
    </section>
  );
};

export interface PageSectionCardProps {
  className?: string;
  classNames?: {
    root?: string;
    header?: string;
    extra?: string;
    body?: string;
  };
  style?: React.CSSProperties;
  styles?: {
    root?: React.CSSProperties;
    header?: React.CSSProperties;
    extra?: React.CSSProperties;
    body?: React.CSSProperties;
  };
  children?: React.ReactNode;
  extra?: React.ReactNode;
  loading?: boolean;
  size?: "small" | "medium";
  status?: "error" | "warning";
  description?: React.ReactNode;
  title?: React.ReactNode;
}

/**
 * 基础页面区块卡片组件。
 * @param {PageSectionCardProps} props
 * @returns
 */
export const PageSectionCard = ({
  className,
  classNames,
  style,
  styles,
  children,
  description,
  extra,
  loading,
  size = "medium",
  status,
  title,
}: PageSectionCardProps) => {
  const STATUSES = {
    error: { root: "border-error", header: "border-b-error/50!", title: "text-error" },
    warning: { root: "border-warning", header: "border-b-warning/50!", title: "text-warning" },
  };

  return (
    <PageSection className={mergeCls(className, classNames?.root)} style={{ ...style, ...styles?.root }}>
      <Card
        className={mergeCls("size-full", STATUSES[status!]?.root, className)}
        classNames={{
          root: classNames?.root,
          header: mergeCls(STATUSES[status!]?.header, classNames?.header),
          extra: classNames?.extra,
          body: classNames?.body,
        }}
        style={style}
        styles={{
          root: styles?.root,
          header: styles?.header,
          extra: styles?.extra,
          body: styles?.body,
        }}
        extra={extra}
        loading={loading}
        size={size}
        title={
          (title || description) && (
            <div className={mergeCls("mb-0 overflow-hidden", description ? "mt-4" : "mt-2")}>
              {title && <h3 className={mergeCls("truncate text-base font-semibold", STATUSES[status!]?.title)}>{title}</h3>}
              {description && <p className="mt-1 mb-4 text-sm font-normal whitespace-normal text-foreground-muted">{description}</p>}
            </div>
          )
        }
      >
        {children}
      </Card>
    </PageSection>
  );
};

export default Object.assign(PageSection, {
  Card: PageSectionCard,
});
