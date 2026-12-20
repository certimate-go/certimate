import { Children as ReactChildren, isValidElement, useCallback, useMemo, useRef } from "react";
import { useTranslation } from "react-i18next";
import { IconCheck, IconChevronDown, IconCircleXFilled } from "@tabler/icons-react";
import { useControllableValue, useHover } from "ahooks";
import { Button, type ButtonProps, Dropdown, type MenuProps, theme } from "antd";
import { type MenuItemType } from "antd/es/menu/interface";

import Show from "@/components/Show";
import { mergeCls } from "@/utils/css";

type ReservedAntdButtonProps = Omit<ButtonProps, "children" | "defaultValue" | "icon" | "iconPlacement" | "value" | "onChange">;
type BaseSelectDropButtonProps = ReservedAntdButtonProps & {
  allowClear?: boolean | SelectDropButtonAllowClearConfig;
  defaultActiveFirstOption?: boolean;
  defaultValue?: string;
  open?: boolean;
  placeholder?: React.ReactNode;
  renderLabel?: (props: { value?: string; option?: SelectItemType; originalNode: React.ReactNode }) => React.ReactNode;
  value?: string;
  onChange?: (value: string | undefined, option: SelectItemType | undefined) => void;
  onOpenChange?: (open: boolean) => void;
};

export type SelectItemType = {
  key?: React.Key;
  icon?: React.ReactNode;
  label: React.ReactNode;
  value: string;
  disabled?: boolean;
};

export type SelectDropButtonProps = BaseSelectDropButtonProps &
  (
    | {
        options: string[] | SelectItemType[];
      }
    | {
        children: React.ReactNode;
      }
  );

export type SelectDropButtonAllowClearConfig = {
  clearIcon?: React.ReactNode;
  disabled?: boolean;
};

/**
 * 选择器下拉项按钮组件。
 * @param {SelectDropButtonProps} props
 * @returns
 */
const SelectDropButton = ({
  className,
  classNames = {},
  style,
  styles = {},
  allowClear,
  disabled,
  defaultActiveFirstOption = true,
  placeholder,
  renderLabel,
  variant,
  onChange,
  ...props
}: SelectDropButtonProps) => {
  const { t } = useTranslation();

  const { token: themeToken } = theme.useToken();

  const [open, setOpen] = useControllableValue<boolean>(props, {
    valuePropName: "open",
    defaultValuePropName: "defaultOpen",
    trigger: "onOpenChange",
  });

  const [value, setValue] = useControllableValue<string | undefined>({
    value: props.value,
    defaultValue: props.defaultValue,
    onChange: (value) => {
      const option = mergedOptions.find((e) => e.value === value);
      onChange?.(value, option);
    },
  });

  const mergedOptions = useMemo<SelectItemType[]>(() => {
    if ("options" in props) {
      return (props.options ?? []).map((item) => {
        const key = typeof item === "string" || typeof item === "number" || typeof item === "bigint" ? item : item.key;
        const icon = typeof item === "string" ? void 0 : item.icon;
        const label = typeof item === "string" ? item : item.label;
        const value = typeof item === "string" ? item : item.value;
        const disabled = typeof item === "string" ? void 0 : item.disabled;
        return { key, icon, label, value, disabled };
      });
    }

    return ReactChildren.toArray(props.children)
      .map<SelectItemType | undefined>((child) => {
        if (!isValidElement(child)) {
          return;
        }

        if (child.type === SelectDropOption) {
          const optionProps = child.props as SelectDropOptionProps;

          return {
            key: child.key ?? optionProps.value,
            disabled: optionProps.disabled,
            icon: optionProps.icon,
            label: optionProps.children,
            value: optionProps.value,
          };
        }

        console.warn("[certimate] ui: `SelectDropButton` contains an invalid child. Only `SelectDropButton.Option` are allowed.");
        return;
      })
      .filter((entry): entry is SelectItemType => entry != null);
  }, [props]);

  const allowClearConfigObj = useMemo(() => (typeof allowClear === "boolean" ? {} : allowClear || {}), [allowClear]);
  const allowClearButtonProps = useMemo(() => ({ disabled: allowClearConfigObj.disabled ?? disabled }), [allowClearConfigObj.disabled, disabled]);

  const buttonElRef = useRef<HTMLButtonElement>(null);
  const isHovering = useHover(() => buttonElRef.current);

  const handleValueChange = useCallback(
    (newValue?: string) => {
      if (newValue === value) return;
      setValue(newValue);
    },
    [mergedOptions, value, onChange]
  );

  const handleValueClear = useCallback(
    (e: React.MouseEvent<HTMLElement>) => {
      e.stopPropagation();

      if (allowClearButtonProps.disabled) return;
      handleValueChange(void 0);
    },
    [allowClearButtonProps.disabled, handleValueChange]
  );

  const menuItems = useMemo<MenuProps["items"]>(() => {
    const hasIcons = mergedOptions.some((item) => !!item.icon);

    const menuItems: MenuProps["items"] = [];
    menuItems.push(
      ...mergedOptions.map((item, index) => {
        const isActive = (value != null && item.value === value) || (value == null && defaultActiveFirstOption && index === 0);
        return {
          key: item.key ?? item.value,
          label: (
            <div className="flex items-center gap-2 overflow-hidden">
              {hasIcons && <div className="size-4">{item.icon}</div>}
              <div className="flex-1 truncate">{item.label}</div>
            </div>
          ),
          disabled: item.disabled,
          icon: <IconCheck className={isActive ? "visible" : "invisible"} size="1.25em" />,
          onClick: () => handleValueChange(item.value),
        };
      })
    );
    return menuItems;
  }, [mergedOptions, defaultActiveFirstOption, value, handleValueChange]);

  const selectedOption = useMemo<SelectItemType | undefined>(() => {
    let option: SelectItemType | undefined;
    if (value == null) {
      if (!defaultActiveFirstOption || mergedOptions.length === 0) return;
      option = mergedOptions[0];
    }

    option ??= mergedOptions.find((item) => item.value === value);
    if (value != null && !option) return { label: <>{value}</>, value };
    return option;
  }, [mergedOptions, defaultActiveFirstOption, value]);
  const selectedMenuItem = useMemo<MenuItemType | undefined>(() => {
    if (selectedOption == null) return;

    const item = menuItems!.find((item) => item!.key === selectedOption?.value);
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
        ref={buttonElRef}
        className={mergeCls("group/selectdropbutton overflow-hidden transition-all", className)}
        classNames={classNames}
        style={style}
        styles={styles}
        {...props}
        disabled={disabled}
        icon={
          allowClear && value && isHovering ? (
            <span
              className={mergeCls({ ["text-foreground-muted/60 hover:text-foreground-muted"]: !allowClearButtonProps.disabled })}
              style={{ color: allowClearButtonProps.disabled ? themeToken.colorTextDisabled : undefined }}
              onClick={handleValueClear}
            >
              {allowClearConfigObj.clearIcon ?? <IconCircleXFilled size="1em" />}
            </span>
          ) : (
            <span className="text-foreground-muted group-hover/selectdropbutton:text-inherit group-active/selectdropbutton:text-inherit">
              <IconChevronDown size="1em" />
            </span>
          )
        }
        iconPlacement="end"
        variant={variant}
        onChange={void 0}
      >
        <div className={mergeCls("w-full text-left overflow-hidden", "content" in classNames && classNames.content)}>
          <Show>
            <Show.Case when={selectedOption == null}>{placeholder ?? t("common.components.selectdropbutton.button")}</Show.Case>
            <Show.Case when={value == null}>{placeholder ?? selectedMenuItem!.label ?? t("common.components.selectdropbutton.button")}</Show.Case>
            <Show.Default>
              {renderLabel ? renderLabel({ value, option: selectedOption, originalNode: selectedMenuItem?.label }) : selectedMenuItem?.label}
            </Show.Default>
          </Show>
        </div>
      </Button>
    </Dropdown>
  );
};

export interface SelectDropOptionProps {
  icon?: React.ReactNode;
  children: React.ReactNode;
  value: string;
  disabled?: boolean;
}

/**
 * 选择器下拉项组件。
 * @param {SelectDropOptionProps} props
 * @returns
 */
const SelectDropOption = ({ children }: SelectDropOptionProps) => {
  return children;
};

export default Object.assign(SelectDropButton, {
  Option: SelectDropOption,
});
