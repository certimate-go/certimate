import { useMemo, useRef, useState } from "react";
import { useSize } from "ahooks";
import { type ButtonProps, Input, type InputProps, theme } from "antd";
import { type TextAreaProps, type TextAreaRef } from "antd/es/input/TextArea";

import { mergeCls } from "@/utils/css";

import CopyButton, { type CopyButtonProps } from "./CopyButton";

export interface CopyableInputProps {
  className?: string;
  style?: React.CSSProperties;
  showCopy?: boolean | CopyableInputShowCopyConfig;
  size?: Exclude<ButtonProps["size"], "middle">;
  suffix?: React.ReactNode;
  suffixPlacement?: "start" | "end";
  value: string;
  variant?: InputProps["variant"];
}

export type CopyableInputShowCopyConfig = {
  disabled?: boolean;
  showText?: boolean;
  onCopied?: CopyButtonProps["onCopied"];
};

const useCopyButtonProps = ({ showCopyConfig, size }: { showCopyConfig: CopyableInputShowCopyConfig; size: ButtonProps["size"] }) => {
  return useMemo(() => {
    let temp: Omit<CopyButtonProps, "value"> = { type: "text", showText: false };

    if (showCopyConfig) {
      temp = {
        ...temp,
        ...showCopyConfig,
      };
    }

    if (size === "large" || size === "middle") {
      temp.size = "medium";
    } else {
      temp.size = "small";
    }

    return temp;
  }, [showCopyConfig, size]);
};

/**
 * 可复制到剪贴板的文本框组件。该文本框是只读的。
 * @param {CopyableInputProps} props
 * @returns
 */
const CopyableInput = ({ className, style, showCopy = true, size, suffix, suffixPlacement = "start", value, variant }: CopyableInputProps) => {
  const copyConfigObj = useMemo(() => (typeof showCopy === "boolean" ? {} : showCopy || {}), [showCopy]);
  const copyButtonProps = useCopyButtonProps({ showCopyConfig: copyConfigObj, size });

  return (
    <Input
      className={className}
      style={style}
      placeholder=""
      readOnly
      size={size}
      suffix={
        <span className={`flex items-center ${suffixPlacement === "end" ? "flex-row-reverse" : ""}`}>
          {suffix}
          {showCopy ? (
            <CopyButton
              classNames={{
                content: "text-foreground-muted group-hover/copybutton:text-foreground",
                icon: "text-foreground-muted group-hover/copybutton:text-foreground",
              }}
              value={value}
              {...copyButtonProps}
            />
          ) : null}
        </span>
      }
      value={value}
      variant={variant}
    />
  );
};

export interface CopyableInputTextAreaProps extends CopyableInputProps {
  autoSize?: TextAreaProps["autoSize"];
}

/**
 * 可复制到剪贴板的多行文本框组件。该文本框是只读的。
 * @param {CopyableInputTextAreaProps} props
 * @returns
 */
const CopyableInputTextArea = ({
  className,
  style,
  autoSize = { minRows: 5, maxRows: 5 },
  showCopy = true,
  size,
  suffix,
  suffixPlacement,
  value,
  ...props
}: CopyableInputTextAreaProps) => {
  const { token: themeToken } = theme.useToken();

  const [inputRef, setInputRef] = useState<TextAreaRef | null>(null);
  const inputElRef = useMemo(() => inputRef?.nativeElement, [inputRef]);
  const inputElSize = useSize(inputElRef);
  const inputElHeight = useMemo(() => inputElSize?.height, [inputElSize?.height]);

  const suffixElRef = useRef<HTMLDivElement | null>(null);
  const suffixElSize = useSize(suffixElRef);
  const suffixElHeight = useMemo(() => suffixElSize?.height, [suffixElSize?.height]);
  const suffixElStyle = useMemo(() => {
    const OFFSET = 4;
    const temp: React.CSSProperties = {
      right: `${themeToken.paddingContentHorizontal - OFFSET}px`,
    };

    if (autoSize && typeof autoSize === "object" && autoSize.maxRows === 1) {
      temp.top = `50%`;
      temp.transform = `translateY(-50%)`;
      temp.msTransform = temp.transform;
      temp.MozTransform = temp.transform;
      temp.WebkitTransform = temp.transform;
      return temp;
    }

    if (suffixElHeight != null && inputElHeight != null && suffixElHeight + (themeToken.paddingContentVertical - OFFSET) >= inputElHeight) {
      temp.top = `50%`;
      temp.transform = `translateY(-50%)`;
      temp.msTransform = temp.transform;
      temp.MozTransform = temp.transform;
      temp.WebkitTransform = temp.transform;
      return temp;
    }

    temp.top = `${themeToken.paddingContentVertical - OFFSET}px`;
    return temp;
  }, [autoSize, themeToken, inputElHeight, suffixElHeight]);

  const copyConfigObj = useMemo(() => (typeof showCopy === "boolean" ? {} : showCopy || {}), [showCopy]);
  const copyButtonProps = useCopyButtonProps({ showCopyConfig: copyConfigObj, size });

  return (
    <div className="relative">
      <Input.TextArea
        ref={setInputRef}
        className={className}
        classNames={{
          textarea: "scrollbar-thin",
        }}
        styles={{
          textarea: {
            paddingRight: showCopy || suffixElRef ? `${(suffixElSize?.width ?? 0) + themeToken.paddingContentHorizontal}px` : void 0,
          },
        }}
        style={style}
        {...props}
        autoSize={autoSize}
        placeholder=""
        readOnly
        size={size}
        value={value}
      />
      <span ref={suffixElRef} className={mergeCls("absolute flex items-center", suffixPlacement === "end" ? "flex-row-reverse" : "")} style={suffixElStyle}>
        {suffix}
        {showCopy ? (
          <CopyButton
            classNames={{
              content: mergeCls({ ["text-foreground-muted group-hover/copybutton:text-foreground"]: !copyButtonProps.disabled }),
              icon: mergeCls({ ["text-foreground-muted group-hover/copybutton:text-foreground"]: !copyButtonProps.disabled }),
            }}
            value={value}
            {...copyButtonProps}
          />
        ) : null}
      </span>
    </div>
  );
};

export default Object.assign(CopyableInput, {
  TextArea: CopyableInputTextArea,
});
