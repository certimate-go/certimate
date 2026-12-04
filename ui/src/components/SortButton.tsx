import { memo, useCallback, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { IconCheck, IconSortAscending, IconSortDescending } from "@tabler/icons-react";
import { useControllableValue } from "ahooks";
import { Button, type ButtonProps, Dropdown, type MenuProps } from "antd";

export interface SortButtonProps {
  className?: string;
  style?: React.CSSProperties;
  children?: React.ReactNode;
  color?: ButtonProps["color"];
  defaultDirection?: SortDirectionType;
  defaultValue?: string;
  direction?: SortDirectionType;
  options: string[] | SortItemType[];
  showDirection?: boolean;
  size?: Exclude<ButtonProps["size"], "middle">;
  type?: ButtonProps["type"];
  value?: string;
  variant?: ButtonProps["variant"];
  onChange?: ((value: string, direction: SortDirectionType | undefined) => void) | ((value: string, direction: SortDirectionType) => void);
  onDirectionChange?: (direction?: SortDirectionType) => void;
  onValueChange?: (value: string) => void;
}

export type SortItemType = {
  label: React.ReactNode;
  value: string;
  disabled?: boolean;
};

export type SortDirectionType = "asc" | "desc";

/**
 * 排序按钮组件。
 * @param {SortButtonProps} props
 * @returns
 */
const SortButton = memo(
  ({ className, style, children, color, options = [], showDirection = true, size, type, variant, onChange, ...props }: SortButtonProps) => {
    const { t } = useTranslation();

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
        label: t("common.components.sortbutton.options.group.label") || "Sort by",
        children: options.map((item) => {
          const key = typeof item === "string" ? item : item.value;
          const label = typeof item === "string" ? item : item.label;
          const disabled = typeof item === "string" ? false : item.disabled;
          return {
            key,
            label,
            disabled,
            icon: <IconCheck className={key === value ? "visible" : "invisible"} size="1.25em" />,
            onClick: () => handleValueChange(key),
          };
        }),
      });

      if (showDirection) {
        menuItems.push({
          key: "direction",
          type: "group",
          label: t("common.components.sortbutton.direction.group.label") || "Order",
          children: [
            {
              key: "asc",
              label: (
                <div className="flex items-center gap-2">
                  <IconSortAscending className="text-foreground/70" size="1.25em" />
                  <span>{t("common.components.sortbutton.direction.asc") || "Ascending"}</span>
                </div>
              ),
              icon: <IconCheck className={direction === "asc" ? "visible" : "invisible"} size="1.25em" />,
              onClick: () => handleDirectionChange("asc"),
            },
            {
              key: "desc",
              label: (
                <div className="flex items-center gap-2">
                  <IconSortDescending className="text-foreground/70" size="1.25em" />
                  <span>{t("common.components.sortbutton.direction.desc") || "Descending"}</span>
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

    const selectedItemLabel = useMemo(() => {
      const selectedItem = options.find((item) => (typeof item === "string" ? item === value : item.value === value));
      return typeof selectedItem === "string" ? selectedItem : selectedItem?.label;
    }, [options, value]);

    return (
      <Dropdown
        classNames={{
          menu: "min-w-[160px]",
        }}
        styles={{
          item: { padding: "0.375rem 0.5rem" },
          itemTitle: { padding: "0.375rem 0.75rem" },
          menu: { padding: "0.5rem 0.25rem" },
        }}
        menu={{
          items: menuItems,
        }}
        trigger={["click"]}
      >
        <Button
          className={className}
          style={style}
          color={color}
          icon={direction === "asc" ? <IconSortAscending size="1.25em" /> : <IconSortDescending size="1.25em" />}
          iconPlacement="start"
          size={size}
          type={type}
          variant={variant}
        >
          {children ?? selectedItemLabel ?? t("common.components.sortbutton.button")}
        </Button>
      </Dropdown>
    );
  }
);

export const decodeSorter = (str: string | null | undefined): { value?: string; direction?: SortDirectionType } => {
  if (!str) {
    return { value: undefined, direction: undefined };
  }

  const direction = str.startsWith("+") ? "asc" : str.startsWith("-") ? "desc" : void 0;
  const value = str.startsWith("+") || str.startsWith("-") ? str.slice(1) : str || void 0;
  return { value, direction };
};

export const encodeSorter = (value: string | null | undefined, direction: SortDirectionType | null | undefined): string | undefined => {
  if (!value) return void 0;
  if (!direction) return value || void 0;
  return `${direction === "asc" ? "+" : "-"}${value}`;
};

export default SortButton;
