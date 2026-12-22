import { type ReactNode, useEffect, useEffectEvent, useState } from "react";
import { useTranslation } from "react-i18next";
import { IconCheck, IconCircleXFilled } from "@tabler/icons-react";
import { AutoComplete, Button, Input, Tag } from "antd";

export interface FilterSearchField {
  key: string;
  label: string;
  icon?: ReactNode;
  // 由外部控件或链接指定的条件只展示可移除的标签。
  options?: { label: string; value: string; hint?: string }[];
}

export interface FilterSearchValue {
  keyword: string;
  filters: Partial<Record<string, string>>;
}

interface Suggestion<T> {
  key: string;
  label: ReactNode;
  data: T;
}

export interface FilterSearchProps<T = never> {
  fields: FilterSearchField[];
  placeholder: string;
  value: FilterSearchValue;
  onSearch: (query: FilterSearchValue, suggestion?: T) => void;
  suggest?: (query: FilterSearchValue) => Promise<Suggestion<T>[]>;
}

type Option = { value: string; label: ReactNode; select: () => void };

// 只提取已知的字段和值，保留其他包含冒号的关键词。
const parseQuery = (text: string, fields: FilterSearchField[], current: FilterSearchValue["filters"]) => {
  const filters = { ...current };
  const words: string[] = [];
  for (const word of text.trim().split(/\s+/)) {
    const separator = word.indexOf(":");
    if (separator < 1) {
      words.push(word);
      continue;
    }
    const key = word.slice(0, separator).toLowerCase();
    const input = word.slice(separator + 1).toLowerCase();
    const field = fields.find((item) => item.key === key);
    const option = field?.options?.find(({ value, label }) => value.toLowerCase() === input || label.toLowerCase() === input);
    if (option) filters[key] = option.value;
    else words.push(word);
  }
  return { keyword: words.join(" "), filters };
};

/**
 * 关键词与单选筛选共用的搜索框。value 为已提交的查询，输入中的草稿只用于联想。
 * 选择联想项时，onSearch 的第二个参数为该项的业务数据。
 */
const FilterSearch = <T,>({ fields, placeholder, value, onSearch, suggest }: FilterSearchProps<T>) => {
  const { t, i18n } = useTranslation();
  const committed = JSON.stringify(value);
  const [input, setInput] = useState({ committed, draft: value.keyword });
  const [menu, setMenu] = useState<"fields" | "typing" | null>(null);
  if (input.committed !== committed) {
    setInput({ committed, draft: value.keyword });
    setMenu(null);
  }
  const { draft } = input;
  const word = draft.split(/\s+/).at(-1) ?? "";
  const field = fields.find(({ key, options }) => options && word.toLowerCase().startsWith(key + ":"));
  const beforeWord = draft.slice(0, draft.length - word.length);
  const query = parseQuery(field && word.length === field.key.length + 1 ? beforeWord : draft, fields, value.filters);
  const fragment = field ? word.slice(field.key.length + 1) : menu === "typing" ? word : "";
  const matches = (text: string) => text.toLowerCase().startsWith(fragment.toLowerCase());

  const suggestionKey = suggest && menu === "typing" && !field && query.keyword ? JSON.stringify([query, i18n.language]) : null;
  const [results, setResults] = useState<{ key: string; items: Suggestion<T>[] }>();
  const loadSuggestions = useEffectEvent(() => suggest?.(query));
  useEffect(() => {
    if (!suggestionKey) return;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const items = await loadSuggestions();
        if (items && !cancelled) setResults({ key: suggestionKey, items });
      } catch {
        // 联想请求失败时仍可直接提交搜索。
        if (!cancelled) setResults(undefined);
      }
    }, 250);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [suggestionKey]);

  const submit = (next: FilterSearchValue, suggestion?: T) => {
    setMenu(null);
    setInput({ committed, draft: next.keyword });
    onSearch(next, suggestion);
  };
  const remove = (key: string) => {
    const filters = { ...query.filters };
    delete filters[key];
    submit({ keyword: query.keyword, filters });
  };

  const options: Option[] = [];
  if (field?.options) {
    for (const { label, value: id, hint } of field.options) {
      if (!matches(label) && !matches(id)) continue;
      options.push({
        value: "option:" + id,
        label: (
          <div className="flex flex-wrap items-center gap-x-2">
            <span className="flex min-w-0 items-center gap-2">
              <span className="truncate">{label}</span>
              {value.filters[field.key] === id && <IconCheck className="shrink-0 text-primary" size={16} />}
            </span>
            {hint && <span className="ml-auto font-mono text-xs text-foreground-muted">{hint}</span>}
          </div>
        ),
        select: () => {
          const next = parseQuery(beforeWord, fields, value.filters);
          submit({ ...next, filters: { ...next.filters, [field.key]: id } });
        },
      });
    }
  } else {
    for (const { key, label, icon, options: choices } of fields) {
      if (!choices || (!matches(key) && !matches(label))) continue;
      options.push({
        value: "field:" + key,
        label: (
          <div className="flex items-center gap-2">
            {icon && <span className="flex text-foreground-muted">{icon}</span>}
            <span className="truncate">{label}</span>
            <span className="ml-auto font-mono text-xs text-foreground-muted">{key}:</span>
          </div>
        ),
        select: () => {
          const prefix = (fragment ? beforeWord : draft).trimEnd();
          setInput({ committed, draft: (prefix ? prefix + " " : "") + key + ":" });
          setMenu("typing");
        },
      });
    }
    if (results?.key === suggestionKey) {
      for (const { key, label, data } of results.items) {
        options.push({ value: "suggestion:" + key, label, select: () => submit(query, data) });
      }
    }
  }

  const active = fields.filter(({ key }) => value.filters[key]);
  return (
    <AutoComplete<string, Option>
      className="w-full min-w-0"
      popupMatchSelectWidth={false}
      styles={{ popup: { root: { minWidth: 0, width: "min(18rem, 100vw - 3rem)" } } }}
      value={draft}
      options={options}
      open={!!menu && options.length > 0}
      defaultActiveFirstOption={false}
      showSearch={{
        filterOption: false,
        onSearch: (draft) => {
          setInput({ committed, draft });
          setMenu("typing");
        },
      }}
      onBlur={() => setMenu(null)}
      onSelect={(_, option) => option.select()}
    >
      <Input.Search
        aria-label={placeholder}
        placeholder={placeholder}
        size="large"
        suffix={
          (draft || active.length > 0) && (
            <Button
              type="text"
              size="small"
              aria-label={t("common.components.filtersearch.reset")}
              className="text-foreground-muted!"
              icon={<IconCircleXFilled size={14} />}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => submit({ keyword: "", filters: {} })}
            />
          )
        }
        classNames={{
          root: "[&>.ant-input-affix-wrapper]:flex-wrap [&>.ant-input-affix-wrapper]:gap-y-1",
          prefix: "contents!",
          input: "min-w-28! flex-1! text-sm! placeholder:text-sm!",
          button: { root: "h-auto!" },
        }}
        prefix={active.map(({ key, label, options }) => {
          const displayValue = options?.find((option) => option.value === value.filters[key])?.label ?? value.filters[key];
          return (
            <Tag
              key={key}
              className="mr-1.5 inline-flex! max-w-[calc(100%-0.375rem)] min-w-0 items-center [&>.ant-tag-close-icon]:shrink-0"
              closable={{ "aria-label": t("common.components.filtersearch.clear", { filter: label }) }}
              onClose={(event) => {
                event.preventDefault();
                remove(key);
              }}
            >
              <span className="truncate" title={displayValue}>
                <span className="text-foreground-muted">{label}: </span>
                {displayValue}
              </span>
            </Tag>
          );
        })}
        onFocus={() => setMenu("fields")}
        onClick={() => {
          if (!menu || !options.length) setMenu("fields");
        }}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing) {
            event.stopPropagation();
            return;
          }
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            setMenu((current) => current ?? "fields");
          } else if (event.key === "Backspace" && !draft && active.length && !event.repeat) {
            remove(active[active.length - 1].key);
          } else if (event.key === "Escape" && menu) {
            event.preventDefault();
            if (field) setInput({ committed, draft: beforeWord.trimEnd() });
            setMenu(null);
          }
        }}
        onSearch={(_, event) => {
          if (event && "key" in event && event.currentTarget instanceof HTMLInputElement) {
            const active = event.currentTarget.getAttribute("aria-activedescendant");
            if (active && document.getElementById(active)) return;
          }
          submit(query);
        }}
      />
    </AutoComplete>
  );
};

export default FilterSearch;
