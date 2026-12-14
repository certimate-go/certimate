import { useContext, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { IconFileImport } from "@tabler/icons-react";
import { useSize } from "ahooks";
import { Button, type ButtonProps, Input, theme } from "antd";
import AntdDisabledContext from "antd/es/config-provider/DisabledContext";
import { type TextAreaProps, type TextAreaRef } from "antd/es/input/TextArea";

import { readFileAsText } from "@/utils/file";

export interface FileTextAreaProps extends Omit<TextAreaProps, "onChange"> {
  showUpload?: boolean | FileTextAreaShowUploadConfig;
  onChange?: (value: string) => void;
}

export type FileTextAreaShowUploadConfig = {
  accept?: string;
  disabled?: boolean;
  draggable?: boolean;
};

const useUploadButtonProps = ({ showUploadConfig, size }: { showUploadConfig: FileTextAreaShowUploadConfig; size: ButtonProps["size"] }) => {
  return useMemo(() => {
    let temp: ButtonProps = { type: "text" };

    if (showUploadConfig) {
      temp = {
        ...temp,
        ...showUploadConfig,
      };
    }

    if (size === "large" || size === "middle") {
      temp.size = "medium";
    } else {
      temp.size = "small";
    }

    return temp;
  }, [showUploadConfig, size]);
};

/**
 * 文件文本输入框组件。支持选择或拖拽文件导入文本内容。
 * @param {FileTextAreaProps} props
 * @returns
 */
const FileTextArea = ({ className, style, autoSize, disabled, readOnly, showUpload = true, size, onChange, ...props }: FileTextAreaProps) => {
  const { t } = useTranslation();

  const { token: themeToken } = theme.useToken();

  const injectedDisabled = useContext(AntdDisabledContext);
  const mergedDisabled = disabled ?? injectedDisabled;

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

  const uploadConfigObj = useMemo(() => (typeof showUpload === "boolean" ? {} : showUpload || {}), [showUpload]);
  const uploadButtonProps = useUploadButtonProps({ showUploadConfig: uploadConfigObj, size });

  const fileInputRef = useRef<HTMLInputElement>(null);
  const dragDepthRef = useRef(0);
  const [dragging, setDragging] = useState(false);
  const isUploadable = !!showUpload && !readOnly && !mergedDisabled && !uploadConfigObj.disabled;
  const isDragable = isUploadable && uploadConfigObj.draggable !== false;

  const importFile = async (file: File) => {
    const value = await readFileAsText(file);
    onChange?.(value);
  };

  const handleButtonClick = () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const { files } = e.target as HTMLInputElement;
    if (files?.length) {
      const value = await readFileAsText(files[0]);
      onChange?.(value);
    }
  };

  const hasFiles = (e: React.DragEvent<HTMLElement>) => Array.from(e.dataTransfer.types).includes("Files");

  const handleDragEnter = (e: React.DragEvent<HTMLElement>) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    if (isDragable) {
      dragDepthRef.current += 1;
      setDragging(true);
    }
  };

  const handleDragOver = (e: React.DragEvent<HTMLElement>) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = isDragable ? "copy" : "none";
  };

  const handleDragLeave = (e: React.DragEvent<HTMLElement>) => {
    if (!hasFiles(e)) return;
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) setDragging(false);
  };

  const handleDrop = (e: React.DragEvent<HTMLElement>) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    dragDepthRef.current = 0;
    setDragging(false);
    const file = e.dataTransfer.files[0];
    if (isDragable && file) void importFile(file);
  };

  return (
    <div className="relative" onDragEnter={handleDragEnter} onDragOver={handleDragOver} onDragLeave={handleDragLeave} onDrop={handleDrop}>
      <Input.TextArea
        ref={setInputRef}
        className={className}
        classNames={{
          textarea: "scrollbar-thin",
        }}
        styles={{
          textarea: {
            paddingRight: showUpload || suffixElRef ? `${(suffixElSize?.width ?? 0) + themeToken.paddingContentHorizontal}px` : void 0,
          },
        }}
        style={style}
        {...props}
        autoSize={autoSize}
        disabled={mergedDisabled}
        readOnly={readOnly}
        size={size}
        onChange={(e) => onChange?.(e.target.value)}
      />
      {dragging && isDragable && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-sm border-2 border-dashed"
          style={{ borderColor: themeToken.colorPrimary, backgroundColor: themeToken.colorPrimaryBg, opacity: 0.6 }}
        />
      )}
      {!readOnly && (
        <>
          <span ref={suffixElRef} className="absolute flex items-center" style={suffixElStyle}>
            {showUpload ? (
              <Button
                aria-label={t("common.components.filetextarea.button")}
                icon={<IconFileImport size="1.25em" />}
                {...uploadButtonProps}
                disabled={uploadConfigObj.disabled ?? mergedDisabled}
                onClick={handleButtonClick}
              />
            ) : null}
          </span>
          <input ref={fileInputRef} type="file" style={{ display: "none" }} accept={uploadConfigObj.accept} onChange={handleFileChange} />
        </>
      )}
    </div>
  );
};

export default FileTextArea;
