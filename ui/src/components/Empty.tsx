import { useTranslation } from "react-i18next";

import Show from "./Show";

export interface EmptyProps {
  className?: string;
  style?: React.CSSProperties;
  title?: React.ReactNode;
  description?: React.ReactNode;
  extra?: React.ReactNode;
  icon?: React.ReactNode;
}

/**
 * 空状态组件。
 * @param props {EmptyProps} props
 * @returns
 */
const Empty = (props: EmptyProps) => {
  const { t } = useTranslation();

  const { className, style, title = t("common.text.nodata"), description, extra, icon } = props;

  return (
    <div className={className} style={style}>
      <div className="relative w-full overflow-hidden">
        <div className="relative top-0 left-0 z-1 flex size-full py-4">
          <div className="relative mx-auto w-full max-w-lg">
            <div className="flex flex-col gap-2 text-center">
              <Show when={!!icon}>
                <div className="mx-auto">
                  <span className="flex size-12 items-center justify-center overflow-hidden rounded-xl border text-foreground-muted shadow-sm">{icon}</span>
                </div>
              </Show>
              <div className="my-2">
                <Show when={!!title}>
                  <div className="pb-2 text-xl text-foreground/80">{title}</div>
                </Show>
                <Show when={!!description}>
                  <div className="text-foreground-muted">{description}</div>
                </Show>
              </div>
              <Show when={!!extra}>
                <div className="text-foreground/80">{extra}</div>
              </Show>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Empty;
