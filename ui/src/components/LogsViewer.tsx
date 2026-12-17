import { forwardRef, memo, useCallback, useImperativeHandle, useMemo, useState } from "react";
import { IconChevronDown, IconChevronRight } from "@tabler/icons-react";
import dayjs from "dayjs";

import { mergeCls } from "@/utils/css";
import { saveFileAsText } from "@/utils/file";

export type LogLevel = "debug" | "info" | "warn" | "error";

export interface LogLine {
  id: string;
  time: number; // timestamp in milliseconds
  level: LogLevel;
  message: string;
  data?: Record<string, unknown>;
}

export interface LogGroup {
  id: string;
  title: string;
  items: LogLine[];
}

export type LogItemType = LogGroup | LogLine;

export interface LogsViewerProps {
  className?: string;
  style?: React.CSSProperties;
  items: LogItemType[];
  showTime?: boolean;
  showLineBreaks?: boolean;
  renderGroupTitle?: (group: LogGroup) => React.ReactNode;
}

export interface LogsViewerRef {
  download: (options?: { filename?: string }) => void;
}

const LEVELS = new Map<LogLevel, { short: string; cn: string | string[]; cnOnData: string | string[] }>([
  ["debug", { short: "DBG", cn: ["text-stone-400", "bg-stone-400/5"], cnOnData: "border-stone-400/30" }],
  ["info", { short: "INF", cn: "text-stone-200", cnOnData: "border-stone-200/30" }],
  ["warn", { short: "WRN", cn: ["text-warning", "bg-warning/5"], cnOnData: "border-warning/30" }],
  ["error", { short: "ERR", cn: ["text-error", "bg-error/5"], cnOnData: "border-error/30" }],
]);

const LogsViewerLine = memo(
  ({ line, showTime, showLineBreaks }: { line: LogLine; showTime: boolean; showLineBreaks: boolean }) => {
    const lv = LEVELS.get(line.level);

    const datetime = dayjs(line.time).format("YYYY-MM-DD HH:mm:ss");

    const expandable = line.data && Object.keys(line.data).length > 0;

    const [open, setOpen] = useState(false);
    const toggleOpen = useCallback(() => {
      if (!expandable) return;
      setOpen((prev) => !prev);
    }, [expandable]);

    return (
      <>
        <div className={mergeCls("flex gap-2 px-3 py-0.5 font-mono text-xs/relaxed", lv?.cn)} onClick={toggleOpen}>
          {showTime && <span className="truncate text-stone-200/80">{`[${datetime}]`}</span>}
          {expandable ? (
            <details
              className={mergeCls("flex-1", showLineBreaks ? "whitespace-normal" : "whitespace-pre-wrap")}
              open={open}
              onToggle={(e) => setOpen(e.currentTarget.open)}
              onClick={(e) => e.stopPropagation()}
            >
              <summary>{line.message}</summary>
            </details>
          ) : (
            <span className={mergeCls("flex-1", showLineBreaks ? "whitespace-normal" : "whitespace-pre-wrap")}>{line.message}</span>
          )}
        </div>

        {open &&
          Object.entries(line.data ?? {}).map(([key, value]) => (
            <div key={key} className={mergeCls("relative ps-3", lv?.cn)}>
              <div className={mergeCls("flex gap-2 border-s-2 py-0.5 px-2 font-mono text-xs/relaxed", lv?.cnOnData)}>
                {showTime && <span className="invisible truncate">{`[${datetime}]`}</span>}
                <span className={mergeCls("flex-1 break-all", showLineBreaks ? "whitespace-normal" : "whitespace-pre-wrap")}>
                  {`${key}: ${JSON.stringify(value)}`}
                </span>
              </div>
            </div>
          ))}
      </>
    );
  },
  (prev, next) => {
    return prev.line.id === next.line.id && prev.showTime === next.showTime && prev.showLineBreaks === next.showLineBreaks;
  }
);

const LogsViewerGroup = memo(
  ({
    group,
    showTime,
    showLineBreaks,
    renderTitle,
  }: {
    group: LogGroup;
    showTime: boolean;
    showLineBreaks: boolean;
    renderTitle?: LogsViewerProps["renderGroupTitle"];
  }) => {
    const [open, setOpen] = useState(true);

    const handleToggle = useCallback((e: React.ToggleEvent<HTMLDetailsElement>) => {
      setOpen(e.currentTarget.open);
    }, []);

    const groupIcon = useMemo(() => (open ? <IconChevronDown size="1.25em" /> : <IconChevronRight size="1.25em" />), [open]);

    return (
      <details className="text-stone-200" open={open} onToggle={handleToggle}>
        <summary className={mergeCls("mb-1 list-none rounded-xl px-2 py-2 hover:bg-stone-200/6 cursor-pointer transition-colors", { "bg-stone-200/6": open })}>
          <div className="flex items-center gap-2 overflow-hidden">
            {groupIcon}
            <div className={mergeCls("flex-1 text-sm", { truncate: !renderTitle })}>{renderTitle?.(group) ?? group.title}</div>
          </div>
        </summary>
        <div className="my-2">
          {group?.items.map((line) => (
            <LogsViewerLine key={line.id} line={line} showTime={showTime} showLineBreaks={showLineBreaks} />
          ))}
        </div>
      </details>
    );
  },
  (prev, next) => {
    return (
      prev.group.id === next.group.id &&
      prev.group.items?.length === next.group.items?.length &&
      prev.group.items.map((item) => item.id).join(";") === next.group.items.map((item) => item.id).join(";") &&
      prev.showTime === next.showTime &&
      prev.showLineBreaks === next.showLineBreaks &&
      prev.renderTitle === next.renderTitle
    );
  }
);

/**
 * 日志查看组件。
 */
const LogsViewer = memo(({ className, style, items = [], showTime = true, showLineBreaks = true, renderGroupTitle }: LogsViewerProps) => {
  const grouped = items.length > 0 && "items" in items[0];

  return (
    <div className={mergeCls("overflow-hidden w-full bg-stone-950 select-text", className)} style={style}>
      {grouped
        ? (items as LogGroup[]).map((group) => (
            <LogsViewerGroup key={group.id} group={group} showTime={showTime} showLineBreaks={showLineBreaks} renderTitle={renderGroupTitle} />
          ))
        : (items as LogLine[]).map((line) => <LogsViewerLine key={line.id} line={line} showTime={showTime} showLineBreaks={showLineBreaks} />)}
    </div>
  );
});

const LogsViewerWithRef = forwardRef<LogsViewerRef, LogsViewerProps>((props, ref) => {
  useImperativeHandle(ref, () => {
    return {
      download: ({ filename }: { filename?: string } = {}) => {
        const NEWLINE = "\n";
        const escape = (str: string) => str.replaceAll("\r", "\\r").replaceAll("\n", "\\n");
        const formatGroup = (group: LogGroup) => {
          return `#${group.id} ${group.title}` + NEWLINE + group.items.map(formatLine).join(NEWLINE);
        };
        const formatLine = (line: LogLine) => {
          const time = dayjs(line.time).format("YYYY-MM-DDTHH:mm:ss.SSSZ");
          const level = LEVELS.get(line.level)?.short ?? "UNK";
          const message = line.message;
          const data = line.data && Object.keys(line.data).length > 0 ? JSON.stringify(line.data) : "";
          return `[${time}] [${level}] ${escape(message)} ${escape(data)}`.trim();
        };

        const items = props.items ?? [];
        const grouped = items.length > 0 && "items" in items[0];
        const logs = grouped ? (items as LogGroup[]).map(formatGroup).join(NEWLINE.repeat(2)) : (items as LogLine[]).map(formatLine).join(NEWLINE);
        saveFileAsText(logs, { filename: filename });
      },
    };
  });

  return <LogsViewer {...props} />;
});

export default LogsViewerWithRef;
