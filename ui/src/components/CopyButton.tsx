import { useCallback, useEffect, useRef, useState } from "react";
import { CopyToClipboard } from "react-copy-to-clipboard";
import { useTranslation } from "react-i18next";
import { IconCheck, IconCopy } from "@tabler/icons-react";
import { App, Button, type ButtonProps } from "antd";

import { mergeCls } from "@/utils/css";

export interface CopyButtonProps {
  className?: string;
  style?: React.CSSProperties;
  color?: ButtonProps["color"];
  disabled?: boolean;
  showText?: boolean;
  size?: Exclude<ButtonProps["size"], "middle">;
  type?: ButtonProps["type"];
  value: string;
  variant?: ButtonProps["variant"];
  onCopied?: () => void;
}

/**
 * 复制到剪贴板按钮组件。
 * @param {CopyButtonProps} props
 * @returns
 */
const CopyButton = ({ className, style, color, disabled, size, showText = true, type, value, variant, onCopied }: CopyButtonProps) => {
  const { t } = useTranslation();

  const { message } = App.useApp();

  const [copied, setCopied] = useState(false);

  const timeoutRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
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
        className={mergeCls("group/copybutton", className)}
        classNames={{
          content: "transition-transform group-active/copybutton:scale-95",
          icon: "transition-transform group-active/copybutton:scale-95",
        }}
        style={style}
        color={color}
        disabled={disabled}
        icon={copied ? <IconCheck color="var(--color-success)" size="1.25em" /> : <IconCopy size="1.25em" />}
        iconPlacement="start"
        size={size}
        type={type}
        variant={variant}
      >
        {showText && (copied ? t("common.components.copybutton.button.copied") : t("common.components.copybutton.button"))}
      </Button>
    </CopyToClipboard>
  );
};

export default CopyButton;
