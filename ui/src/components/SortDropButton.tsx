import { useCallback, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { IconCheck, IconSortAscending, IconSortDescending } from "@tabler/icons-react";
import { useControllableValue } from "ahooks";
import { Button, type ButtonProps, Dropdown, type MenuProps } from "antd";
import { type MenuItemGroupType, type MenuItemType } from "antd/es/menu/interface";

import Show from "@/components/Show";
import { mergeCls } from "@/utils/css";
import { type SortDirectionType } from "@/utils/sort";

export type SortItemType = {
  key?: React.Key;
  label: React.ReactNode;
  value: string;
  disabled?: boolean;
};

export { type SortDirectionType };

export interface SortDropButtonProps extends Omit<ButtonProps, "defaultValue" | "icon" | "iconPlacement" | "value" | "onChange"> {
  defaultDirection?: SortDirectionType;
  defaultValue?: string;
  direction?: SortDirectionType;
  open?: boolean;
  options: string[] | SortItemType[];
  showDirection?: boolean;
  showText?: boolean;
  value?: string;
  onChange?: ((value: string, direction: SortDirectionType | undefined) => void) | ((value: string, direction: SortDirectionType) => void);
  onDirectionChange?: (direction?: SortDirectionType) => void;
  onOpenChange?: (open: boolean) => void;
  onValueChange?: (value: string) => void;
}

/**
 * 排序下拉项按钮组件。
 * @param {SortDropButtonProps} props
 * @returns
 */
const SortDropButton = ({
  className,
  classNames = {},
  style,
  styles = {},
  children,
  disabled,
  options = [],
  showDirection = true,
  showText = true,
  onChange,
  ...props
}: SortDropButtonProps) => {
  const { t } = useTranslation();

  const [open, setOpen] = useControllableValue<boolean>(props, {
    valuePropName: "open",
    defaultValuePropName: "defaultOpen",
    trigger: "onOpenChange",
  });

  const [direction, setDirection] = useControllableValue<SortDirectionType>(props, {
    valuePropName: "direction",
    defaultValue: "desc",
    defaultValuePropName: "defaultDirection",
    trigger: "onDirectionChange",
  });

  const [value, setValue] = useControllableValue<string>(props, {
    valuePropName: "value",
    defaultValue: typeof options[0] === "string" ? options[0] : options[0]?.value,
    defaultValuePropName: "defaultValue",
    trigger: "onValueChange",
  });

  const mergedOptions = useMemo<SortItemType[]>(
    () =>
      options.map((item) => {
        const label = typeof item === "string" ? item : item.label;
        const value = typeof item === "string" ? item : item.value;
        const disabled = typeof item === "string" ? void 0 : item.disabled;
        return { label, value, disabled };
      }),
    [options]
  );

  const handleDirectionChange = useCallback(
    (newDirection: SortDirectionType) => {
      if (newDirection === direction) return;
      setDirection(newDirection);
      onChange?.(value, newDirection);
    },
    [direction, value, onChange]
  );

  const handleValueChange = useCallback(
    (newValue: string) => {
      if (newValue === value) return;
      setValue(newValue);
      onChange?.(newValue, showDirection ? direction : (void 0 as unknown as SortDirectionType));
    },
    [direction, showDirection, value, onChange]
  );

  const menuItems = useMemo<MenuProps["items"]>(() => {
    const menuItems: MenuProps["items"] = [];

    menuItems.push({
      key: "items",
      type: "group",
      label: t("common.components.sortdropbutton.options.group.label") || "Sort by",
      children: mergedOptions.map(({ key, label, value: val, disabled }) => {
        return {
          key: key ?? val,
          label,
          disabled,
          icon: <IconCheck className={val === value ? "visible" : "invisible"} size="1.25em" />,
          onClick: () => handleValueChange(val),
        };
      }),
    });

    if (showDirection) {
      menuItems.push({
        key: "direction",
        type: "group",
        label: t("common.components.sortdropbutton.direction.group.label") || "Order",
        children: [
          {
            key: "asc",
            label: (
              <div className="flex items-center gap-2">
                <IconSortAscending size="1.25em" />
                <span>{t("common.components.sortdropbutton.direction.asc") || "Ascending"}</span>
              </div>
            ),
            icon: <IconCheck className={direction === "asc" ? "visible" : "invisible"} size="1.25em" />,
            onClick: () => handleDirectionChange("asc"),
          },
          {
            key: "desc",
            label: (
              <div className="flex items-center gap-2">
                <IconSortDescending size="1.25em" />
                <span>{t("common.components.sortdropbutton.direction.desc") || "Descending"}</span>
              </div>
            ),
            icon: <IconCheck className={direction === "desc" ? "visible" : "invisible"} size="1.25em" />,
            onClick: () => handleDirectionChange("desc"),
          },
        ],
      });
    }

    return menuItems;
  }, [options, value, direction, showDirection, handleValueChange, handleDirectionChange]);

  const selectedOption = useMemo<SortItemType | undefined>(() => {
    if (value == null) return;

    const option = mergedOptions.find((item) => item.value === value);
    if (value != null && !option) return { label: <>{value}</>, value };
    return option;
  }, [mergedOptions, value]);
  const selectedMenuItem = useMemo<MenuItemType | undefined>(() => {
    if (selectedOption == null) return;

    const item = (menuItems![0] as MenuItemGroupType).children!.find((item) => item!.key === selectedOption?.value);
    if (selectedOption && !item) return { key: selectedOption.value, label: selectedOption.label };
    return item as MenuItemType;
  }, [menuItems, selectedOption]);

  return (
    <Dropdown
      classNames={{
        menu: "min-w-[160px] max-h-[320px] overflow-y-auto sm:max-h-max sm:overflow-y-hidden",
      }}
      styles={{
        item: { padding: "0.375rem 0.5rem" },
        itemTitle: { padding: "0.375rem 0.75rem" },
        menu: { padding: "0.5rem 0.25rem" },
      }}
      disabled={disabled}
      menu={{
        items: menuItems,
      }}
      open={open}
      trigger={["click"]}
      onOpenChange={(open) => setOpen(open)}
    >
      <Button
        className={className}
        classNames={classNames}
        style={style}
        styles={styles}
        {...props}
        disabled={disabled}
        icon={direction === "asc" ? <IconSortAscending size="1.25em" /> : <IconSortDescending size="1.25em" />}
        iconPlacement="start"
        onChange={void 0}
      >
        <div className={mergeCls("w-full text-left overflow-hidden", "content" in classNames && classNames.content)}>
          <Show when={showText}>{children ?? selectedMenuItem?.label ?? t("common.components.sortdropbutton.button")}</Show>
        </div>
      </Button>
    </Dropdown>
  );
};

export default SortDropButton;
