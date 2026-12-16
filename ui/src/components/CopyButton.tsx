import { useCallback, useEffect, useRef, useState } from "react";
import { CopyToClipboard } from "react-copy-to-clipboard";
import { useTranslation } from "react-i18next";
import { IconCheck, IconCopy } from "@tabler/icons-react";
import { App, Button, type ButtonProps } from "antd";

import Show from "@/components/Show";
import { mergeCls } from "@/utils/css";

export interface CopyButtonProps extends Omit<ButtonProps, "defaultValue" | "icon" | "iconPlacement" | "value" | "onChange"> {
  showText?: boolean;
  value: string;
  onCopied?: () => void;
}

/**
 * 复制到剪贴板按钮组件。
 * @param {CopyButtonProps} props
 * @returns
 */
const CopyButton = ({ className, style, classNames = {}, styles = {}, children, showText = true, value, onCopied, ...props }: CopyButtonProps) => {
  const { t } = useTranslation();

  const { message } = App.useApp();

  const [copied, setCopied] = useState(false);

  const timeoutRef = useRef<ReturnType<typeof setTimeout> | undefined>(void 0);
  useEffect(() => () => clearTimeout(timeoutRef.current), []);

  const handleCopy = useCallback(
    (_: string, result: boolean) => {
      if (result) {
        clearTimeout(timeoutRef.current);
        timeoutRef.current = setTimeout(() => setCopied(false), 1500);
        setCopied(true);

        onCopied?.();

        if (!showText) {
          message.success(t("common.components.copybutton.button.copied"));
        }
      }
    },
    [showText, onCopied]
  );

  return (
    <CopyToClipboard text={value} onCopy={handleCopy}>
      <Button
        aria-label={t("common.components.copybutton.button")}
        className={mergeCls("group/copybutton", className)}
        classNames={{
          ...classNames,
          content: mergeCls("transition-transform group-active/copybutton:scale-95", "content" in classNames ? classNames.content : ""),
          icon: mergeCls("transition-transform group-active/copybutton:scale-95", "icon" in classNames ? classNames.icon : ""),
        }}
        style={style}
        styles={styles}
        {...props}
        icon={copied ? <IconCheck color="var(--color-success)" size="1.25em" /> : <IconCopy size="1.25em" />}
        iconPlacement="start"
        onChange={void 0}
      >
        <Show when={showText}>{copied ? t("common.components.copybutton.button.copied") : (children ?? t("common.components.copybutton.button"))}</Show>
      </Button>
    </CopyToClipboard>
  );
};

export default CopyButton;
