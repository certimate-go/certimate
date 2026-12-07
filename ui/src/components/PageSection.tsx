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

export interface PageSectionColProps {
  className?: string;
  style?: React.CSSProperties;
  children?: React.ReactNode;
}

/**
 * 基础页面区块列排列组件。
 * @param {PageSectionColProps} props
 * @returns
 */
export const PageSectionCol = ({ className, style, children }: PageSectionColProps) => {
  return (
    <div className={mergeCls("space-y-6 overflow-hidden", className)} style={style}>
      {children}
    </div>
  );
};

export interface PageSectionCardProps {
  className?: string;
  classNames?: {
    root?: string;
    card?: string;
    header?: string;
    extra?: string;
    body?: string;
  };
  style?: React.CSSProperties;
  styles?: {
    root?: React.CSSProperties;
    card?: React.CSSProperties;
    header?: React.CSSProperties;
    extra?: React.CSSProperties;
    body?: React.CSSProperties;
  };
  children?: React.ReactNode;
  extra?: React.ReactNode;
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
  extra,
  size = "medium",
  status,
  description,
  title,
}: PageSectionCardProps) => {
  return (
    <PageSection className={mergeCls(className, classNames?.root)} style={{ ...style, ...styles?.root }}>
      <Card
        className={mergeCls("size-full", status === "error" ? "border-error" : status === "warning" ? "border-warning" : "", classNames?.card)}
        classNames={{
          header: mergeCls(status === "error" ? "!border-b-error/50" : status === "warning" ? "!border-b-warning/50" : "", classNames?.header),
          extra: classNames?.extra,
          body: classNames?.body,
        }}
        style={styles?.card}
        styles={{
          header: styles?.header,
          extra: styles?.extra,
          body: styles?.body,
        }}
        size={size}
        title={
          (title || description) && (
            <div className={mergeCls("mb-0 overflow-hidden", description ? "mt-4" : "mt-2")}>
              {title && <h3 className="truncate text-base font-semibold">{title}</h3>}
              {description && <p className="mt-1 mb-4 text-sm font-normal whitespace-normal text-foreground/70">{description}</p>}
            </div>
          )
        }
        extra={extra}
      >
        {children}
      </Card>
    </PageSection>
  );
};

export default Object.assign(PageSection, {
  Col: PageSectionCol,
  Card: PageSectionCard,
});
