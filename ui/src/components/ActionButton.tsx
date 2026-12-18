import { Children as ReactChildren, isValidElement, useMemo } from "react";
import { IconDots } from "@tabler/icons-react";
import { useControllableValue } from "ahooks";
import { Button, type ButtonProps, Dropdown, type MenuProps, Tooltip } from "antd";
import { type MenuItemType } from "antd/es/menu/interface";

import Show from "@/components/Show";
import useBrowserResponsive, { type BrowserResponsiveType } from "@/hooks/useBrowserResponsive";
import { mergeCls } from "@/utils/css";

type ActionButtonItemType = {
  key: React.Key;
  props: ActionButtonProps;
  expanded: boolean;
};

type ActionDividerItemType = {
  key: React.Key;
  type: "divider";
};

type ActionItemType = ActionButtonItemType | ActionDividerItemType;

const normalizeMenuItems = (entries: ActionItemType[], hasIcons: boolean): MenuProps["items"] => {
  const items: MenuProps["items"] = [];
  let previousItemIsDivider = false;

  entries.forEach((entry) => {
    if ("type" in entry) {
      if (items.length > 0 && !previousItemIsDivider) {
        items.push({ key: entry.key, type: "divider" });
        previousItemIsDivider = true;
      }
      return;
    }

    const { props } = entry;
    items.push({
      key: entry.key,
      label: props.text ?? props.children,
      danger: props.danger || props.color === "danger",
      disabled: props.disabled,
      icon: props.icon ?? (hasIcons ? <span className="ant-icon" /> : void 0),
      onClick: ((event) => props.onClick?.(event.domEvent as React.MouseEvent<HTMLButtonElement>)) as MenuItemType["onClick"],
    });
    previousItemIsDivider = false;
  });

  if (items[items.length - 1]?.type === "divider") items.pop();
  return items;
};

type ReservedAntdButtonProps = Omit<ButtonProps, "text">;

export interface ActionButtonProps extends ReservedAntdButtonProps {
  responsive?: boolean | BrowserResponsiveType;
  text?: React.ReactNode;
  tooltip?: boolean | string;
}

/**
 * 操作按钮组件。
 * @param {ActionButtonGroupProps} props
 * @returns
 */
const ActionButton = ({ text, tooltip, ...props }: ActionButtonProps) => {
  const label = text ?? props.children;

  const { responsive: _, ...buttonProps } = props;

  return (
    <Tooltip
      disabled={props.disabled || tooltip === false}
      mouseEnterDelay={1}
      open={props.disabled || tooltip === false ? false : void 0}
      title={typeof tooltip === "string" ? tooltip : label}
    >
      <Button {...buttonProps} />
    </Tooltip>
  );
};

/**
 * 操作按钮分隔线组件。
 * @returns
 */
const ActionButtonDivider = () => {
  return null;
};

export interface ActionButtonGroupProps {
  className?: string;
  style?: React.CSSProperties;
  children: React.ReactNode;
  dropdownProps?: {
    open?: boolean;
    onOpenChange?: (open: boolean) => void;
  };
  dropdownButtonProps?: ReservedAntdButtonProps;
}

/**
 * 操作按钮组组件。支持为每个操作按钮配置独立的响应式断点。
 * @param {ActionButtonGroupProps} props
 * @returns
 */
const ActionButtonGroup = ({ className, style, children, dropdownProps, ...props }: ActionButtonGroupProps) => {
  const browserResponsive = useBrowserResponsive();

  const [open, setOpen] = useControllableValue<boolean>(dropdownProps, {
    valuePropName: "open",
    defaultValuePropName: "defaultOpen",
    trigger: "onOpenChange",
  });

  const { className: buttonClassName, disabled, icon = <IconDots size="1.25em" />, variant, ...buttonProps } = props.dropdownButtonProps ?? {};

  const actionItems = useMemo<ActionItemType[]>(
    () =>
      ReactChildren.toArray(children)
        .map<ActionItemType | undefined>((child, index) => {
          if (!isValidElement(child)) {
            return;
          }

          if (child.type === ActionButtonDivider) {
            return { key: child.key ?? `$divider_${index}`, type: "divider" };
          }

          if (child.type === ActionButton) {
            const actionProps = child.props as ActionButtonProps;
            const breakpoint = typeof actionProps.responsive === "string" ? actionProps.responsive : "md";

            return {
              key: child.key ?? `$action_${index}`,
              props: actionProps,
              expanded: !!actionProps.responsive && browserResponsive[breakpoint],
            };
          }

          console.warn("[certimate] ui: `ActionButton.Group` contains an invalid child. Only `ActionButton` and `ActionButton.Divider` are allowed.");
          return;
        })
        .filter((entry): entry is ActionItemType => entry != null),
    [browserResponsive, children]
  );
  const expandedActionItems = useMemo(() => actionItems.filter((entry): entry is ActionButtonItemType => "props" in entry && entry.expanded), [actionItems]);
  const collapsedActionItems = useMemo(() => actionItems.filter((entry) => "type" in entry || !entry.expanded), [actionItems]);

  const hasIcons = useMemo(() => actionItems.some((entry) => "props" in entry && !!entry.props.icon), [actionItems]);
  const menuItems = useMemo(() => normalizeMenuItems(collapsedActionItems, hasIcons), [collapsedActionItems, hasIcons]);

  return (
    <div className={mergeCls("flex items-center justify-end", className)} style={style}>
      {expandedActionItems.map(({ key, props: actionProps }) => (
        <ActionButton {...actionProps} key={key} className={actionProps.className} disabled={disabled || actionProps.disabled} />
      ))}

      <Show when={!!menuItems?.length}>
        <Dropdown
          disabled={disabled}
          menu={{
            items: menuItems,
          }}
          open={open}
          trigger={["click"]}
          onOpenChange={(open) => setOpen(open)}
        >
          <Button
            className={mergeCls("group/actionbutton overflow-hidden transition-all", buttonClassName)}
            {...buttonProps}
            disabled={disabled}
            icon={icon}
            variant={variant}
          />
        </Dropdown>
      </Show>
    </div>
  );
};

export default Object.assign(ActionButton, {
  Divider: ActionButtonDivider,
  Group: ActionButtonGroup,
});
