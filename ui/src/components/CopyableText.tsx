import { useMemo, useRef, useState } from "react";
import { useSize } from "ahooks";
import { type ButtonProps, Input, type InputProps, theme } from "antd";
import { type TextAreaProps, type TextAreaRef } from "antd/es/input/TextArea";

import CopyButton, { type CopyButtonProps } from "./CopyButton";

export interface CopyableTextProps {
  className?: string;
  style?: React.CSSProperties;
  showCopy?: boolean | CopyableTextShowCopyConfig;
  size?: Exclude<ButtonProps["size"], "middle">;
  suffix?: React.ReactNode;
  suffixPlacement?: "start" | "end";
  value: string;
  variant?: InputProps["variant"];
}

export type CopyableTextShowCopyConfig = {
  disabled?: boolean;
  showText?: boolean;
  onCopied?: CopyButtonProps["onCopied"];
};

const useCopyButtonProps = ({ showCopy, size }: { showCopy: boolean | CopyableTextShowCopyConfig; size: Exclude<ButtonProps["size"], "middle"> }) => {
  return useMemo(() => {
    let temp: Omit<CopyButtonProps, "value"> = { type: "text" };

    if (typeof showCopy === "boolean") {
      temp.showText = false;
    } else {
      temp = {
        ...temp,
        ...showCopy,
      };
    }

    if (size === "large") {
      temp.size = "medium";
    } else {
      temp.size = "small";
    }

    return temp;
  }, [showCopy, size]);
};

/**
 * 复制到剪贴板文本框组件。
 * @param {CopyableTextProps} props
 * @returns
 */
const CopyableText = ({ className, style, showCopy = true, size, suffix, suffixPlacement = "start", value, variant }: CopyableTextProps) => {
  const copyButtonProps = useCopyButtonProps({ showCopy, size });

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
          {showCopy ? <CopyButton value={value} {...copyButtonProps} /> : null}
        </span>
      }
      value={value}
      variant={variant}
    />
  );
};

export interface CopyableTextAreaProps extends CopyableTextProps {
  autoSize?: TextAreaProps["autoSize"];
}

/**
 * 复制到剪贴板多行文本框组件。
 * @param {CopyableTextAreaProps} props
 * @returns
 */
const CopyableTextArea = ({
  className,
  style,
  autoSize = { minRows: 5, maxRows: 5 },
  showCopy = true,
  size,
  suffix,
  suffixPlacement,
  value,
  variant,
}: CopyableTextAreaProps) => {
  const { token: themeToken } = theme.useToken();

  const [inputRef, setInputRef] = useState<TextAreaRef | null>(null);
  const inputElRef = useMemo(() => inputRef?.nativeElement, [inputRef]);
  const inputElSize = useSize(inputElRef);
  const inputElHeight = useMemo(() => inputElSize?.height, [inputElSize?.height]);

  const suffixElRef = useRef<HTMLDivElement | null>(null);
  const suffixElSize = useSize(suffixElRef);
  const suffixElHeight = useMemo(() => suffixElSize?.height, [suffixElSize?.height]);
  const suffixElStyle = useMemo(() => {
    const temp: React.CSSProperties = {
      right: `${themeToken.paddingContentHorizontal - 4}px`,
    };

    if (autoSize && typeof autoSize === "object" && autoSize.maxRows === 1) {
      temp.top = `50%`;
      temp.transform = `translateY(-50%)`;
      return temp;
    }

    if (suffixElHeight != null && inputElHeight != null && suffixElHeight + (themeToken.paddingContentVertical - 4) >= inputElHeight) {
      temp.top = `50%`;
      temp.transform = `translateY(-50%)`;
      return temp;
    }

    temp.top = `${themeToken.paddingContentVertical - 4}px`;
    return temp;
  }, [autoSize, themeToken, inputElHeight, suffixElHeight]);

  const copyButtonProps = useCopyButtonProps({ showCopy, size });

  return (
    <div className={"relative"}>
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
        autoSize={autoSize}
        placeholder=""
        readOnly
        size={size}
        value={value}
        variant={variant}
      />
      <span ref={suffixElRef} className={`absolute flex items-center ${suffixPlacement === "end" ? "flex-row-reverse" : ""}`} style={suffixElStyle}>
        {suffix}
        {showCopy ? <CopyButton value={value} {...copyButtonProps} /> : null}
      </span>
    </div>
  );
};

export default Object.assign(CopyableText, {
  Area: CopyableTextArea,
});
