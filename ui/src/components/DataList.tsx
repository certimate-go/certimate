import { memo, useCallback, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { useControllableValue } from "ahooks";
import { Card, Checkbox, type CheckboxChangeEvent, Empty, Listy, Spin, theme } from "antd";

import Show from "@/components/Show";
import { mergeCls } from "@/utils/css";

export interface DataListProps<T = any> {
  className?: string;
  classNames?: {
    root?: string;
    header?: string;
  };
  style?: React.CSSProperties;
  styles?: {
    root?: React.CSSProperties;
    header?: React.CSSProperties;
  };
  empty?: React.ReactNode;
  header?: React.ReactNode;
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

interface DataListItemProps<T = any> {
  item: T;
  index: number;
  rowSelection: boolean | DataListRowSelection<T>;
  selectedRowKeys: React.Key[];
  renderItem: (item: T, index: number) => React.ReactNode;
  rowKey: keyof T | ((item: T, index: number) => React.Key);
  innerRowSelection: DataListRowSelection<T>;
  onSelectItem: (e: CheckboxChangeEvent, item: T, index: number) => void;
}

/**
 * 数据列表项组件。
 * @param {DataListItemProps} props
 * @returns
 */
const DataListItem: React.FC<DataListItemProps> = memo(
  ({ item, index, rowSelection, selectedRowKeys, renderItem, rowKey, innerRowSelection, onSelectItem }) => {
    const checked = rowSelection && selectedRowKeys.includes(getRowKey(rowKey, item, index));

    return (
      <div className={mergeCls("flex gap-2 overflow-hidden sm:gap-4")}>
        {rowSelection && (
          <div className="select-none">
            {innerRowSelection.renderCell?.(item, index, checked) || <Checkbox checked={checked} onChange={(e) => onSelectItem(e, item, index)} />}
          </div>
        )}
        <div className="flex-1 overflow-hidden">{renderItem(item, index)}</div>
      </div>
    );
  },
  (prev, next) => {
    const prevKey = getRowKey(prev.rowKey, prev.item, prev.index);
    const nextKey = getRowKey(next.rowKey, next.item, next.index);
    const prevChecked = prev.selectedRowKeys.includes(prevKey);
    const nextChecked = next.selectedRowKeys.includes(nextKey);
    return (
      prev.item === next.item && prev.index === next.index && prevChecked === nextChecked && prev.renderItem === next.renderItem && prev.rowKey === next.rowKey
    );
  }
);

/**
 * 数据列表组件。
 * @param {DataListProps} props
 * @returns
 */
const DataList = <T,>({
  className,
  classNames,
  style,
  styles,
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
      color: themeToken.colorTextBase,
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

  const innerRowSelection = useMemo(() => (typeof rowSelection === "boolean" ? {} : rowSelection || {}), [rowSelection]);
  const [selectedRowKeys, setSelectedRowKeys] = useControllableValue<React.Key[]>(innerRowSelection, {
    valuePropName: "selectedRowKeys",
    defaultValue: [],
    defaultValuePropName: "defaultSelectedRowKeys",
    trigger: "onChange",
  });

  const itemKeys = useMemo(() => items.map((e, i) => getRowKey(rowKey, e, i)), [items, rowKey]);

  const selectedAll = useMemo(() => {
    return !!(itemKeys.length && itemKeys.length === selectedRowKeys.length && itemKeys.every((key) => selectedRowKeys.includes(key)));
  }, [itemKeys, selectedRowKeys]);

  const mergedHeader = useMemo(() => {
    if (header) return header;
    if (rowSelection && selectedRowKeys.length) {
      return t("common.components.datalist.header.selection", { selected: selectedRowKeys.length, total: items.length });
    }
    return null;
  }, [header, rowSelection, selectedRowKeys, items.length, t]);

  const handleSelectItem = useCallback(
    (e: CheckboxChangeEvent, item: T, index: number) => {
      const checked = e.target.checked;
      const key = getRowKey(rowKey, item, index);
      const keys = checked ? [...selectedRowKeys, key] : selectedRowKeys.filter((k) => k !== key);
      setSelectedRowKeys(keys);

      innerRowSelection.onSelect?.(
        item,
        index,
        checked,
        items.filter((e, i) => keys.includes(getRowKey(rowKey, e, i)))
      );
    },
    [items, innerRowSelection, rowKey, selectedRowKeys, setSelectedRowKeys]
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
        className={mergeCls("relative overflow-hidden select-auto", className, classNames?.root)}
        style={{ ...style, ...styles?.root }}
        styles={{
          header: {
            padding: 0,
            minHeight: "auto",
          },
          body: {
            padding: 0,
          },
        }}
        title={
          showHeader && (
            <div
              className={mergeCls("flex items-center gap-2 overflow-hidden sm:gap-4", classNames?.header)}
              style={{ ...mergedheaderStyles, ...styles?.header }}
            >
              {rowSelection && (
                <div className="select-none">
                  <Checkbox
                    checked={selectedAll}
                    disabled={!items.length}
                    indeterminate={selectedRowKeys.length > 0 && !selectedAll}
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
                item: mergedListItemStyles,
              }}
              items={items}
              itemRender={(item, index) => (
                <DataListItem
                  item={item}
                  index={index}
                  rowSelection={rowSelection}
                  selectedRowKeys={selectedRowKeys}
                  renderItem={renderItem}
                  rowKey={rowKey}
                  innerRowSelection={innerRowSelection}
                  onSelectItem={handleSelectItem}
                />
              )}
              rowKey={rowKey}
            />
          </Show.Case>
          <Show.Default>{empty || <Empty description={t("common.text.nodata")} />}</Show.Default>
        </Show>
      </Card>
    </Spin>
  );
};

export default DataList;
