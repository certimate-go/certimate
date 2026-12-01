import { Card } from "antd";

import { mergeCls } from "@/utils/css";

export interface SectionProps {
  className?: string;
  style?: React.CSSProperties;
  children?: React.ReactNode;
}

export const Section = ({ className, style, children }: SectionProps) => {
  return (
    <section className={className} style={style}>
      {children}
    </section>
  );
};

export interface SectionGridProps {
  className?: string;
  style?: React.CSSProperties;
  children?: React.ReactNode;
}

const SectionGrid = ({ className, style, children }: SectionGridProps) => {
  return (
    <div className={mergeCls("space-y-6 overflow-hidden", className)} style={style}>
      {children}
    </div>
  );
};

export interface SectionCardProps {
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
  size?: "small" | "medium";
  subtitle?: React.ReactNode;
  title?: React.ReactNode;
}

const SectionCard = ({ className, classNames, style, styles, children, extra, size = "medium", subtitle, title }: SectionCardProps) => {
  return (
    <Section className={className} style={style}>
      <Card
        className={mergeCls("size-full", classNames?.root)}
        classNames={{
          header: classNames?.header,
          extra: classNames?.extra,
          body: classNames?.body,
        }}
        style={styles?.root}
        styles={{
          header: styles?.header,
          extra: styles?.extra,
          body: styles?.body,
        }}
        size={size}
        title={
          (title || subtitle) && (
            <div className={mergeCls("mb-0 overflow-hidden", subtitle ? "mt-4" : "mt-2")}>
              {title && <h2 className="truncate text-base font-semibold">{title}</h2>}
              {subtitle && <p className="text-sm font-normal whitespace-normal text-foreground/70">{subtitle}</p>}
            </div>
          )
        }
        extra={extra}
      >
        {children}
      </Card>
    </Section>
  );
};

export default Object.assign(Section, {
  Grid: SectionGrid,
  Card: SectionCard,
});
