import { useState } from "react";
import { IconChevronDown, IconChevronRight } from "@tabler/icons-react";
import dayjs from "dayjs";

import { mergeCls } from "@/utils/css";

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
  group: React.ReactNode;
  items: LogLine[];
}

export type LogItemType = LogGroup | LogLine;

export interface LogViewerProps {
  className?: string;
  style?: React.CSSProperties;
  items: LogItemType[];
  showTime?: boolean;
  showLineBreaks?: boolean;
}

const LEVELS = new Map<LogLevel, { cn: string | string[]; cn2: string | string[] }>([
  ["debug", { cn: "text-stone-400", cn2: "border-stone-400/30" }],
  ["info", { cn: "text-stone-200", cn2: "border-stone-200/30" }],
  ["warn", { cn: ["text-warning", "bg-warning/6"], cn2: "border-warning/30" }],
  ["error", { cn: ["text-error", "bg-error/6"], cn2: "border-error/30" }],
]);

const InternalLogLine = ({ line, showTime, showLineBreaks }: { line: LogLine; showTime: boolean; showLineBreaks: boolean }) => {
  const lv = LEVELS.get(line.level);

  const datetime = dayjs(line.time).format("YYYY-MM-DD HH:mm:ss");

  const expandable = line.data && Object.keys(line.data).length > 0;

  const [open, setOpen] = useState(false);
  const toggleOpen = () => {
    if (!expandable) return;
    setOpen(!open);
  };

  return (
    <>
      <div className={mergeCls("flex gap-2 px-3 py-0.5 font-mono text-xs/relaxed", lv?.cn)} onClick={toggleOpen}>
        {showTime && <span className="truncate whitespace-nowrap text-stone-200/80">{`[${datetime}]`}</span>}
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
          <div className={mergeCls("relative flex gap-2 px-2 py-0.5 font-mono text-xs/relaxed border-warning/20 border-s-2 ms-3", lv?.cn, lv?.cn2)}>
            {showTime && <span className="invisible truncate whitespace-nowrap">{`[${datetime}]`}</span>}
            <span className={mergeCls("flex-1 break-all", showLineBreaks ? "whitespace-normal" : "whitespace-pre-wrap")}>
              {`${key}: ${JSON.stringify(value)}`}
            </span>
          </div>
        ))}
    </>
  );
};

const InternalLogGroup = ({ group, showTime, showLineBreaks }: { group: LogGroup; showTime: boolean; showLineBreaks: boolean }) => {
  const [open, setOpen] = useState(true);

  return (
    <details className="text-stone-200" open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary className={mergeCls("mb-1 list-none rounded-xl px-2 py-2 hover:bg-stone-200/6 cursor-pointer transition-colors", { "bg-stone-200/6": open })}>
        <div className="flex items-center gap-2 overflow-hidden">
          {open ? <IconChevronDown size="1.25em" /> : <IconChevronRight size="1.25em" />}
          <div className={mergeCls("flex-1 text-sm", { truncate: typeof group.group === "string" })}>{group.group}</div>
        </div>
      </summary>
      <div className="my-2">
        {group?.items.map((line) => (
          <InternalLogLine key={line.id} line={line} showTime={showTime} showLineBreaks={showLineBreaks} />
        ))}
      </div>
    </details>
  );
};

const LogsViewer = ({ className, style, items = [], showTime = true, showLineBreaks = true }: LogViewerProps) => {
  const grouped = items.length > 0 && "group" in items[0];

  return (
    <div className={mergeCls("overflow-hidde w-full bg-stone-950 select-auto", className)} style={style}>
      {grouped
        ? (items as LogGroup[]).map((group) => <InternalLogGroup key={group.id} group={group} showTime={showTime} showLineBreaks={showLineBreaks} />)
        : (items as LogLine[]).map((line) => <InternalLogLine key={line.id} line={line} showTime={showTime} showLineBreaks={showLineBreaks} />)}
    </div>
  );
};

export default LogsViewer;
