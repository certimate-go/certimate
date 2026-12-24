import type { ReactNode } from "react";
import { AutoComplete, Input, InputNumber, Radio, Select, Switch } from "antd";

import type { SchemaColumn } from "@/api/providerschema";
import CodeTextArea from "@/components/CodeTextArea";
import FileTextArea from "@/components/FileTextArea";
import MultipleSplitValueInput from "@/components/MultipleSplitValueInput";
import { unitFieldProps } from "./schemaValueTypes";

const optionList = (col: SchemaColumn, t: (key: string) => string) =>
  (col.options ?? []).map((o) => ({ label: o.labelKey ? t(o.labelKey) : o.value, value: o.value }));

export const renderControl = (
  col: SchemaColumn,
  t: (key: string) => string,
  events?: { onBlur?: () => void; onSelect?: (value: string) => void }
): ReactNode => {
  const placeholder = col.placeholderKey ? t(col.placeholderKey) : undefined;
  switch (col.secret && col.valueType === "text" ? "secret" : col.valueType) {
    case "switch":
      return <Switch />;
    case "number":
      return <InputNumber changeOnBlur={false} placeholder={placeholder} style={{ width: "100%" }} {...unitFieldProps("digit", col.unitKey, t)} />;
    case "select":
      return (
        <Select onSelect={events?.onSelect} allowClear={col.allowClear} placeholder={placeholder} options={optionList(col, t)} style={{ width: "100%" }} />
      );
    case "radio":
      return <Radio.Group options={optionList(col, t)} />;
    case "secret":
      return <Input.Password allowClear={col.allowClear} placeholder={placeholder} autoComplete="new-password" />;
    case "fileText":
      return <FileTextArea allowClear={col.allowClear} placeholder={placeholder} autoSize={{ minRows: 3, maxRows: 10 }} />;
    case "code":
      return (
        <CodeTextArea
          style={{
            height: "auto",
            minHeight: "64px",
            maxHeight: "256px",
          }}
          language={col.widget === "script" ? ["shell", "powershell"] : col.language}
          onBlur={events?.onBlur}
          lineWrap={false}
          placeholder={placeholder}
        />
      );
    case "multipleSplit":
      return (
        <MultipleSplitValueInput
          separator={col.separator ?? ";"}
          modalTitle={col.modalTitleKey ? t(col.modalTitleKey) : undefined}
          placeholderInModal={col.modalPlaceholderKey ? t(col.modalPlaceholderKey) : undefined}
          placeholder={placeholder}
          splitOptions={{ trimSpace: true, removeEmpty: true }}
        />
      );
    case "textarea":
      return (
        <Input.TextArea
          classNames={{
            textarea: "scrollbar-thin",
          }}
          placeholder={placeholder}
          autoSize={{ minRows: 2, maxRows: 6 }}
        />
      );
    case "autocomplete":
      return (
        <AutoComplete
          allowClear={col.allowClear}
          placeholder={placeholder}
          options={optionList(col, t)}
          showSearch={{
            filterOption: (input, option) => {
              if (col.filterMode === "none") return true;
              const text = String(option?.value ?? "").toLowerCase();
              return col.filterMode === "prefix" ? text.startsWith(input.toLowerCase()) : text.includes(input.toLowerCase());
            },
          }}
        />
      );
    case "text":
    default:
      return (
        <Input
          type={col.inputType}
          allowClear={col.allowClear}
          autoComplete={col.autoComplete}
          placeholder={placeholder}
          {...unitFieldProps("text", col.unitKey, t)}
        />
      );
  }
};
