import { useControllableValue } from "ahooks";
import { Card, Segmented, theme } from "antd";

import CodeTextArea from "@/components/CodeTextArea";
import { type WorkflowGraph } from "@/domain/workflow";

export type WorkflowGraphFormatType = "json" | "yaml";

export interface WorkflowGraphSnippetProps {
  className?: string;
  style?: React.CSSProperties;
  content?: string;
  defaultContent?: string;
  defaultFormat?: WorkflowGraphFormatType;
  extra?: React.ReactNode;
  format?: WorkflowGraphFormatType;
  readOnly?: boolean;
  onContentChange?: (content: string) => void;
  onFormatChange?: (format: WorkflowGraphFormatType) => void;
}

export interface WorkflowGraphSnippetRef {
  validate: () => { graph: WorkflowGraph } | { graph?: WorkflowGraph; errors: string[] };
}

const WorkflowGraphSnippet = ({ className, style, extra, readOnly, ...props }: WorkflowGraphSnippetProps) => {
  const { token: themeToken } = theme.useToken();

  const formats = [
    ["yaml", "YAML"],
    ["json", "JSON"],
  ] satisfies [WorkflowGraphFormatType, string][];

  const [content, setContent] = useControllableValue<string>(props, {
    valuePropName: "content",
    defaultValuePropName: "defaultContent",
    trigger: "onContentChange",
  });

  const [format, setFormat] = useControllableValue<WorkflowGraphFormatType>(props, {
    valuePropName: "format",
    defaultValue: "yaml",
    defaultValuePropName: "defaultFormat",
    trigger: "onFormatChange",
  });

  return (
    <Card
      className={className}
      style={style}
      styles={{
        header: { padding: 0, minHeight: "auto", backgroundColor: themeToken.colorBgElevated },
        body: { padding: 0, overflow: "hidden" },
      }}
      title={
        <div className="flex items-center justify-between gap-4 p-2">
          <div className="flex flex-2 items-center">
            <Segmented
              className="rounded-md shadow-sm"
              classNames={{
                item: "px-2",
              }}
              options={formats.map(([value, label]) => ({
                value,
                label: label,
              }))}
              value={format}
              onChange={(format) => setFormat(format)}
            />
          </div>
          {extra}
        </div>
      }
    >
      <CodeTextArea
        className="size-full rounded-none"
        style={{
          marginTop: "1px",
          border: "none",
        }}
        language={format}
        lineWrap={false}
        value={content}
        onChange={(value) => setContent(value)}
        readOnly={readOnly}
      />
    </Card>
  );
};

export default WorkflowGraphSnippet;
