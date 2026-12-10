import { isValidElement, memo, useMemo } from "react";

import { useBrowserResponsive } from "@/hooks";
import { mergeCls } from "@/utils/css";

export interface PageHeaderProps {
  className?: string;
  style?: React.CSSProperties;
  title?: React.ReactNode;
  description?: React.ReactNode;
  extra?: React.ReactNode | PageHeaderExtraConfig;
}

type PageHeaderExtraConfig = {
  primary?: React.ReactNode;
  secondary?: React.ReactNode;
  reverse?: boolean;
  wrap?: boolean;
};

/**
 * 基础页面头部组件。
 * @param {PageHeaderProps} props
 * @returns
 */
const PageHeader = ({ className, style, title, description, extra }: PageHeaderProps) => {
  const responsive = useBrowserResponsive();

  const extraConfigObj = useMemo(() => (isValidElement(extra) ? { primary: extra, wrap: false } : ((extra || {}) as PageHeaderExtraConfig)), [extra]);
  const { primary: primaryExtra, secondary: secondaryExtra, reverse = false, wrap: wrappable = true } = extraConfigObj;
  const wrapped = useMemo(() => wrappable && !responsive.sm, [wrappable, responsive.sm]);

  return (
    <div className={mergeCls("flex gap-x-2 gap-y-4 sm:gap-x-4 mb-4", wrappable ? "flex-wrap sm:flex-nowrap" : "", className)} style={style}>
      <div className={mergeCls("flex gap-2 sm:gap-4", wrappable ? "w-full sm:w-auto sm:flex-1" : "flex-1")}>
        <InternalMain className={wrappable ? "w-full sm:w-auto" : ""}>
          <InternalTitle>{title}</InternalTitle>
          <InternalDescription>{description}</InternalDescription>
        </InternalMain>
        {reverse ? (
          <>
            {!wrapped && <InternalPrimaryExtra>{primaryExtra}</InternalPrimaryExtra>}
            <InternalSecondaryExtra>{secondaryExtra}</InternalSecondaryExtra>
          </>
        ) : (
          <>
            <InternalSecondaryExtra>{secondaryExtra}</InternalSecondaryExtra>
            {!wrapped && <InternalPrimaryExtra>{primaryExtra}</InternalPrimaryExtra>}
          </>
        )}
      </div>
      {wrapped && <InternalPrimaryExtra className="w-full sm:w-auto">{primaryExtra}</InternalPrimaryExtra>}
    </div>
  );
};

const InternalMain = memo(({ className, children }: { className?: string; children?: React.ReactNode }) => {
  if (!children) return null;
  return <div className={mergeCls("min-h-10 flex-1", className)}>{children}</div>;
});

const InternalTitle = memo(({ className, children }: { className?: string; children?: React.ReactNode }) => {
  if (!children) return null;
  return <h1 className={mergeCls("text-2xl/10 font-medium text-foreground/80", className)}>{children}</h1>;
});

const InternalDescription = memo(({ className, children }: { className?: string; children?: React.ReactNode }) => {
  if (!children) return null;
  return <p className={mergeCls("mt-1 mb-0 text-sm text-foreground-muted/80", className)}>{children}</p>;
});

const InternalPrimaryExtra = memo(({ className, children }: { className?: string; children?: React.ReactNode }) => {
  if (!children) return null;
  return <div className={mergeCls("flex gap-2 sm:justify-end sm:gap-4", className)}>{children}</div>;
});

const InternalSecondaryExtra = memo(({ className, children }: { className?: string; children?: React.ReactNode }) => {
  if (!children) return null;
  return <div className={mergeCls("flex gap-2 sm:justify-end sm:gap-4", className)}>{children}</div>;
});

export default PageHeader;
