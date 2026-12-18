import { isValidElement, memo, useCallback, useMemo, useRef } from "react";
import { useTranslation } from "react-i18next";
import { useControllableValue, useHover } from "ahooks";
import { Card, Checkbox, type CheckboxChangeEvent, Empty, Listy, Spin, theme } from "antd";

import Show from "@/components/Show";
import { mergeCls } from "@/utils/css";

export interface DataListProps<T = any> {
  className?: string;
  classNames?: {
    root?: string;
    header?: string;
    item?: string;
  };
  style?: React.CSSProperties;
  styles?: {
    root?: React.CSSProperties;
    header?: React.CSSProperties;
    item?: React.CSSProperties;
  };
  empty?: React.ReactNode;
  header?:
    | React.ReactNode
    | {
        extra?: React.ReactNode;
        title?: React.ReactNode;
      };
  items: T[];
  loading?: boolean;
  renderItem: (item: T, index: number) => React.ReactNode;
  rowKey: keyof T | ((item: T, index: number) => React.Key);
  rowSelection?: boolean | DataListRowSelection<T>;
  size?: "large" | "medium" | "small";
  showHeader?: boolean;
}

export type DataListRowSelection<T = any> = {
  defaultSelectedRowKeys?: React.Key[];
  renderCell?: (item: T, index: number, selected: boolean) => React.ReactNode;
  selectedRowKeys?: React.Key[];
  onChange?: (keys: React.Key[]) => void;
  onSelect?: (item: T, index: number, selected: boolean, selectedItems: T[]) => void;
};

const getRowKey = <T,>(rowKey: keyof T | ((item: T, index: number) => React.Key), item: T, index: number): React.Key => {
  return rowKey instanceof Function ? rowKey(item, index) : (item[rowKey] as React.Key);
};

/**
 * 数据列表组件。
 * @param {DataListProps} props
 * @returns
 */
const DataList = <T,>({
  className,
  classNames = {},
  style,
  styles = {},
  empty,
  header,
  items = [],
  loading,
  renderItem,
  rowKey,
  rowSelection = false,
  size = "large",
  showHeader = false,
}: DataListProps<T>) => {
  const { t } = useTranslation();

  const { token: themeToken } = theme.useToken();

  const rowSelectionObj = useMemo(() => (typeof rowSelection === "boolean" ? {} : rowSelection || {}), [rowSelection]);
  const [selectedRowKeys, setSelectedRowKeys] = useControllableValue<React.Key[]>(rowSelectionObj, {
    valuePropName: "selectedRowKeys",
    defaultValue: [],
    defaultValuePropName: "defaultSelectedRowKeys",
    trigger: "onChange",
  });

  const itemKeys = useMemo(() => items.map((e, i) => getRowKey(rowKey, e, i)), [items, rowKey]);

  const hasSelectedAll = useMemo(() => {
    return !!(itemKeys.length && itemKeys.length === selectedRowKeys.length && itemKeys.every((key) => selectedRowKeys.includes(key)));
  }, [itemKeys, selectedRowKeys]);

  const mergedPaddings = useMemo(() => {
    const paddingBlockMap = { small: "8px", medium: "12px", large: "16px" };
    const paddingInlineMap = { small: "8px", medium: "8px", large: "16px" };
    return {
      block: paddingBlockMap[size as keyof typeof paddingBlockMap] ?? paddingBlockMap.large,
      inline: paddingInlineMap[size as keyof typeof paddingInlineMap] ?? paddingInlineMap.large,
    };
  }, [size]);
  const mergedheaderStyles = useMemo(
    () => ({
      paddingBlock: mergedPaddings.block,
      paddingInline: mergedPaddings.inline,
      background: themeToken.colorBgElevated,
    }),
    [mergedPaddings, themeToken]
  );
  const mergedListItemStyles = useMemo(
    () => ({
      paddingBlock: mergedPaddings.block,
      paddingInline: mergedPaddings.inline,
    }),
    [mergedPaddings]
  );

  const mergedHeader = useMemo(() => {
    const defaultTitle =
      rowSelection && selectedRowKeys.length
        ? t("common.components.datalist.header.selection", { selected: selectedRowKeys.length, total: items.length })
        : null;

    if (header) {
      if (isValidElement(header)) {
        return header;
      } else if (typeof header === "object") {
        return (
          <div className="flex size-full items-center justify-between gap-4">
            <div className="flex-1 truncate">{"title" in header && header.title ? header.title : defaultTitle}</div>
            <div className="overflow-hidden">{"extra" in header && header.extra}</div>
          </div>
        );
      }
    }

    return <div className="truncate">{defaultTitle}</div>;
  }, [header, rowSelection, selectedRowKeys, items.length, t]);

  const handleSelectItem = useCallback(
    (e: CheckboxChangeEvent, item: T, index: number) => {
      const checked = e.target.checked;
      const key = getRowKey(rowKey, item, index);
      setSelectedRowKeys((prevKeys) => {
        const keys = checked ? [...prevKeys, key] : prevKeys.filter((k) => k !== key);

        setTimeout(() => {
          rowSelectionObj.onSelect?.(
            item,
            index,
            checked,
            items.filter((e, i) => keys.includes(getRowKey(rowKey, e, i)))
          );
        }, 0);

        return keys;
      });
    },
    [items, rowSelectionObj, rowKey]
  );

  const handleSelectAll = useCallback(
    (e: CheckboxChangeEvent) => {
      const checked = e.target.checked;
      const keys = checked ? itemKeys : [];
      setSelectedRowKeys(keys);
    },
    [itemKeys, setSelectedRowKeys]
  );

  return (
    <Spin className="select-none" spinning={loading}>
      <Card
        className={mergeCls("relative overflow-hidden select-text", className, classNames.root)}
        style={{ ...style, ...styles.root }}
        styles={{
          header: { padding: 0, minHeight: "auto" },
          body: { padding: 0 },
        }}
        title={
          showHeader && (
            <div
              className={mergeCls("flex items-center gap-2 overflow-hidden sm:gap-4", classNames.header)}
              style={{ ...mergedheaderStyles, ...styles.header }}
            >
              {rowSelection && (
                <div className="select-none">
                  <Checkbox
                    checked={hasSelectedAll}
                    disabled={!items.length}
                    indeterminate={selectedRowKeys.length > 0 && !hasSelectedAll}
                    onChange={handleSelectAll}
                  />
                </div>
              )}
              <div className="flex-1 overflow-hidden text-sm">{mergedHeader}</div>
            </div>
          )
        }
      >
        <Show>
          <Show.Case when={!!items.length}>
            <Listy<T>
              styles={{
                item: { padding: 0 },
              }}
              items={items}
              itemRender={(item, index) => {
                const selectable = !!rowSelection;
                const selected = selectable && selectedRowKeys.includes(getRowKey(rowKey, item, index));
                return (
                  <DataListItem
                    className={classNames.item}
                    style={{ ...mergedListItemStyles, ...styles.item }}
                    item={item}
                    index={index}
                    selectable={selectable}
                    selected={selected}
                    render={renderItem}
                    renderSelectionCell={rowSelectionObj?.renderCell}
                    onSelect={handleSelectItem}
                  />
                );
              }}
              rowKey={rowKey}
            />
          </Show.Case>
          <Show.Default>{empty || <Empty description={t("common.text.nodata")} />}</Show.Default>
        </Show>
      </Card>
    </Spin>
  );
};

interface DataListItemProps<T = any> {
  className?: string;
  style?: React.CSSProperties;
  item: T;
  index: number;
  selectable: boolean;
  selected: boolean;
  render: (item: T, index: number) => React.ReactNode;
  renderSelectionCell?: DataListRowSelection<T>["renderCell"];
  onSelect: (e: CheckboxChangeEvent, item: T, index: number) => void;
}

/**
 * 数据列表项组件。
 * @param {DataListItemProps} props
 * @returns
 */
const DataListItem: React.FC<DataListItemProps> = memo(
  ({ className, style, item, index, selectable, selected, render, renderSelectionCell, onSelect }) => {
    const { token: themeToken } = theme.useToken();

    const itemElRef = useRef<HTMLDivElement>(null);

    const isHovering = useHover(itemElRef);

    return (
      <div
        ref={itemElRef}
        className={mergeCls("overflow-hidden", selectable ? "flex gap-4" : "", className)}
        style={{
          ...style,
          backgroundColor: selected ? (isHovering ? themeToken.colorPrimaryBgHover : themeToken.colorPrimaryBg) : void 0,
        }}
      >
        {selectable && (
          <div className="select-none">
            {renderSelectionCell?.(item, index, selected) || <Checkbox checked={selected} onChange={(e) => onSelect(e, item, index)} />}
          </div>
        )}
        <div className={mergeCls("overflow-hidden", selectable ? "flex-1" : "")}>{render(item, index)}</div>
      </div>
    );
  },
  (prev, next) => {
    return (
      prev.className === next.className &&
      prev.style?.paddingBlock === next.style?.paddingBlock && // only compare the styles passed from the parent
      prev.style?.paddingInline === next.style?.paddingInline && // only compare the styles passed from the parent
      prev.item === next.item &&
      prev.index === next.index &&
      prev.selectable === next.selectable &&
      prev.selected === next.selected &&
      prev.render === next.render &&
      prev.renderSelectionCell === next.renderSelectionCell
    );
  }
);

export default DataList;
