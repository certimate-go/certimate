import { useContext, useMemo, useRef } from "react";
import { json } from "@codemirror/lang-json";
import { yaml } from "@codemirror/lang-yaml";
import { StreamLanguage } from "@codemirror/language";
import { powerShell } from "@codemirror/legacy-modes/mode/powershell";
import { shell } from "@codemirror/legacy-modes/mode/shell";
import { basicSetup } from "@uiw/codemirror-extensions-basic-setup";
import { vscodeDarkInit, vscodeLightInit } from "@uiw/codemirror-theme-vscode";
import CodeMirror, { EditorView, type ReactCodeMirrorProps, type ReactCodeMirrorRef } from "@uiw/react-codemirror";
import { useFocusWithin, useHover } from "ahooks";
import { theme } from "antd";
import AntdDisabledContext from "antd/es/config-provider/DisabledContext";
import { type TextAreaProps } from "antd/es/input/TextArea";

import { useBrowserTheme } from "@/hooks";
import { mergeCls } from "@/utils/css";

type ReservedAntdTextAreaProps = Pick<TextAreaProps, "autoFocus" | "defaultValue" | "disabled" | "placeholder" | "readOnly" | "status">;
type ReservedReactCodeMirrorProps = Pick<ReactCodeMirrorProps, "value" | "onChange">;
type ReservedHTMLDivProps = Omit<React.HTMLAttributes<HTMLDivElement>, "placeholder" | "onChange">;

export interface CodeTextAreaProps extends ReservedAntdTextAreaProps, ReservedReactCodeMirrorProps, ReservedHTMLDivProps {
  className?: string;
  style?: React.CSSProperties;
  language?: string | string[];
  lineHighlight?: boolean;
  lineNumbers?: boolean;
  lineWrap?: boolean;
  status?: TextAreaProps["status"]; // TODO: support status
  variant?: Extract<TextAreaProps["variant"], "outlined" | "borderless" | "filled">;
}

/**
 * 代码文本输入框组件。支持多种编程语言的语法高亮。
 * @param {CodeTextAreaProps} props
 * @returns
 */
const CodeTextArea = ({
  className,
  style,
  disabled,
  language,
  lineHighlight = true,
  lineNumbers = true,
  lineWrap = true,
  readOnly,
  variant = "outlined",
  onChange,
  ...props
}: CodeTextAreaProps) => {
  const { token: themeToken } = theme.useToken();

  const { theme: browserTheme } = useBrowserTheme();

  const injectedDisabled = useContext(AntdDisabledContext);
  const mergedDisabled = disabled ?? injectedDisabled;

  const cmRef = useRef<ReactCodeMirrorRef>(null);
  const isFocusing = useFocusWithin(() => cmRef.current?.editor);
  const isHovering = useHover(() => cmRef.current?.editor);

  const computedVariantColor = useMemo<{ background?: string; foreground?: string }>(() => {
    let bg = mergedDisabled ? themeToken.colorBgContainerDisabled : themeToken.colorBgContainer;

    if (variant === "borderless") {
      bg = "transparent";
    } else if (variant === "filled") {
      bg = themeToken.colorBgContainerDisabled;
      if (mergedDisabled) bg = themeToken.colorBgContainerDisabled;
      else if (isFocusing) bg = themeToken.colorBgContainer;
      else if (isHovering) bg = themeToken.colorBgTextHover;
    }

    return {
      background: bg,
      foreground: mergedDisabled ? themeToken.colorTextDisabled : themeToken.colorText,
    };
  }, [themeToken, variant, mergedDisabled, isFocusing, isHovering]);

  const computedVariantStyle = useMemo<React.CSSProperties>(() => {
    const temp: React.CSSProperties = {
      backgroundColor: computedVariantColor.background,
      color: computedVariantColor.foreground,
    };

    if (variant === "borderless" || variant === "filled") {
      if (mergedDisabled) {
        return temp;
      }

      return {
        ...temp,
        borderColor: isFocusing ? themeToken.colorPrimaryActive : void 0,
        borderStyle: isFocusing ? themeToken.lineType : "none",
        borderWidth: isFocusing ? `${themeToken.lineWidth}px` : "0",
      };
    }

    return {
      ...temp,
      borderColor: mergedDisabled
        ? themeToken.colorBorder
        : isFocusing
          ? themeToken.colorPrimaryActive
          : isHovering
            ? themeToken.colorPrimaryActive
            : themeToken.colorBorder,
      borderStyle: themeToken.lineType,
      borderWidth: `${themeToken.lineWidth}px`,
    };
  }, [themeToken, variant, mergedDisabled, isFocusing, isHovering, computedVariantColor.background, computedVariantColor.foreground]);

  const cmTheme = (browserTheme === "dark" ? vscodeDarkInit : vscodeLightInit)({
    settings: {
      fontFamily: themeToken.fontFamily,
      fontSize: themeToken.fontSize,
      background: "transparent",
      foreground: mergedDisabled ? themeToken.colorTextDisabled : themeToken.colorText,
      gutterBackground: computedVariantColor.background,
      gutterForeground: mergedDisabled ? themeToken.colorTextDisabled : themeToken.colorText,
      lineHighlight: lineHighlight ? themeToken.colorBgTextHover : "transparent",
    },
  });
  const cmExtensions = (() => {
    const temp: NonNullable<ReactCodeMirrorProps["extensions"]> = [
      basicSetup({
        foldGutter: false,
        dropCursor: false,
        allowMultipleSelections: false,
        indentOnInput: false,
      }),
    ];

    if (lineWrap) {
      temp.push(EditorView.lineWrapping);
    }

    const langs = Array.isArray(language) ? language : [language];
    langs.forEach((lang) => {
      switch (lang) {
        case "shell":
          temp.push(StreamLanguage.define(shell));
          break;
        case "json":
          temp.push(json());
          break;
        case "powershell":
        case "pwsh":
          temp.push(StreamLanguage.define(powerShell));
          break;
        case "yaml":
          temp.push(yaml());
          break;
      }
    });

    return temp;
  })();

  return (
    <CodeMirror
      ref={cmRef}
      className={mergeCls("transition-all overflow-hidden scrollbar-thin", { "cursor-not-allowed": mergedDisabled }, className)}
      style={{
        borderRadius: `${themeToken.borderRadius}px`,
        ...computedVariantStyle,
        ...style,
      }}
      basicSetup={{
        allowMultipleSelections: false,
        dropCursor: false,
        foldGutter: false,
        highlightActiveLine: lineHighlight,
        lineNumbers: lineNumbers,
        indentOnInput: false,
      }}
      editable={!mergedDisabled}
      extensions={cmExtensions}
      maxHeight="100%"
      maxWidth="100%"
      readOnly={readOnly}
      theme={cmTheme}
      onChange={onChange}
      {...(props as ReactCodeMirrorProps)}
    />
  );
};

export default CodeTextArea;
