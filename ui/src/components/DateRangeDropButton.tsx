import { useCallback, useMemo, useRef, useState } from "react";
import { getI18n, useTranslation } from "react-i18next";
import { IconChevronDown, IconCircleXFilled } from "@tabler/icons-react";
import { useControllableValue, useHover } from "ahooks";
import { Button, type ButtonProps, DatePicker, Dropdown, type GetProps, theme } from "antd";
import dayjs, { type Dayjs } from "dayjs";
import { produce } from "immer";

import Show from "@/components/Show";
import { mergeCls } from "@/utils/css";

type ReservedAntdButtonProps = Omit<ButtonProps, "children" | "defaultValue" | "icon" | "iconPlacement" | "value" | "onChange">;
type ReservedAntdDateRangePickerProps = Pick<GetProps<typeof DatePicker.RangePicker>, "disabledDate" | "maxDate" | "minDate">;
type NullableDayjs = Dayjs | null | undefined;

export type DateRangePresetItemType = {
  key?: React.Key;
  label: React.ReactNode;
  value: [NullableDayjs | (() => NullableDayjs), NullableDayjs | (() => NullableDayjs)];
  disabled?: boolean;
};

export interface DateRangeDropButtonProps extends ReservedAntdButtonProps, ReservedAntdDateRangePickerProps {
  allowClear?: boolean | DateRangeDropButtonAllowClearConfig;
  allowEmpty?: boolean | [boolean, boolean];
  defaultValue?: [NullableDayjs, NullableDayjs];
  format?: string | ((date: Dayjs) => string);
  open?: boolean;
  placeholder?: React.ReactNode;
  presets?: DateRangePresetItemType[];
  renderLabel?: (props: { value?: [NullableDayjs, NullableDayjs]; originalNode: React.ReactNode }) => React.ReactNode;
  value?: [NullableDayjs, NullableDayjs];
  onChange?: (dateRanges: [NullableDayjs, NullableDayjs], dateStrings: [string | undefined, string | undefined]) => void;
  onOpenChange?: (open: boolean) => void;
}

export type DateRangeDropButtonAllowClearConfig = {
  clearIcon?: React.ReactNode;
  disabled?: boolean;
};

/**
 * 日期范围选择器下拉项按钮组件。
 * @param {DateRangeDropButtonProps} props
 * @returns
 */
const DateRangeDropButton = ({
  className,
  classNames = {},
  style,
  styles = {},
  allowClear,
  allowEmpty,
  disabled,
  disabledDate,
  format = "YYYY-MM-DD",
  maxDate,
  minDate,
  placeholder,
  presets = [],
  renderLabel,
  variant,
  ...props
}: DateRangeDropButtonProps) => {
  const { t } = useTranslation();

  const { token: themeToken } = theme.useToken();

  const { defaultValue: _, value: __, ...buttonProps } = props;

  const [open, setOpen] = useControllableValue<boolean>(props, {
    valuePropName: "open",
    defaultValuePropName: "defaultOpen",
    trigger: "onOpenChange",
  });

  const [value, setValue] = useControllableValue<[NullableDayjs, NullableDayjs] | undefined>(props, {
    valuePropName: "value",
    defaultValuePropName: "defaultValue",
    trigger: "onChange",
  });

  const allowClearConfigObj = useMemo(() => (typeof allowClear === "boolean" ? {} : allowClear || {}), [allowClear]);
  const allowClearButtonProps = useMemo(() => ({ disabled: allowClearConfigObj.disabled ?? disabled }), [allowClearConfigObj.disabled, disabled]);

  const formatter = useCallback(
    (date: NullableDayjs) => {
      if (date == null) return void 0;
      return typeof format === "function" ? format(date) : date.format(format);
    },
    [format]
  );

  const formattedValue = useMemo(() => {
    if (value == null) return;
    if (value[0] != null && value[1] == null) return formatter(value[0]);
    if (value[0] == null && value[1] != null) return formatter(value[1]);
    if (value[0] != null && value[1] != null) return formatter(value[0]) + " ~ " + formatter(value[1]);
  }, [value, formatter]);

  const [panelVisible, setPanelVisible] = useState(false);

  const buttonElRef = useRef<HTMLButtonElement>(null);
  const isHovering = useHover(() => buttonElRef.current);

  const handleValueClear = useCallback(
    (e: React.MouseEvent<HTMLElement>) => {
      e.stopPropagation();

      if (allowClearButtonProps.disabled) return;
      setValue(void 0);
    },
    [allowClearButtonProps.disabled]
  );

  return (
    <Dropdown
      destroyOnHidden
      disabled={disabled}
      menu={{
        items: [
          ...presets.map((preset, index) => ({
            key: preset.key ?? `$preset_${index}`,
            label: preset.label,
            onClick() {
              const d1 = typeof preset.value[0] === "function" ? preset.value[0]() : preset.value[0];
              const d2 = typeof preset.value[1] === "function" ? preset.value[1]() : preset.value[1];
              setValue([d1, d2]);
              setOpen(false);
            },
          })),
          {
            key: "$custom",
            label: (
              <div
                style={{ position: "relative", overflow: "hidden" }}
                onClick={(e) => {
                  e.stopPropagation();
                  setPanelVisible(true);
                }}
              >
                <div>{t("common.components.daterangedropbutton.option.custom")}</div>
                <div
                  onClick={(e) => {
                    e.stopPropagation();
                  }}
                >
                  <DatePicker.RangePicker
                    styles={{
                      root: {
                        position: "absolute",
                        bottom: 0,
                        opacity: 0,
                        insetInlineStart: 0,
                        pointerEvents: "none",
                      },
                    }}
                    allowEmpty={allowEmpty}
                    disabledDate={disabledDate}
                    maxDate={maxDate}
                    minDate={minDate}
                    open={panelVisible}
                    onChange={(dateRanges) => {
                      const d1 = dateRanges?.[0];
                      const d2 = dateRanges?.[1];
                      setValue(dateRanges != null ? [d1, d2] : void 0);
                      setOpen(false);
                      setPanelVisible(false);
                    }}
                  />
                </div>
              </div>
            ),
          },
        ],
      }}
      open={open}
      placement="bottom"
      trigger={["click"]}
      onOpenChange={(open) => {
        setOpen(open);
        if (!open) {
          setPanelVisible(false);
        }
      }}
    >
      <Button
        ref={buttonElRef}
        className={mergeCls("group/daterangedropbutton overflow-hidden transition-all", className)}
        classNames={classNames}
        style={style}
        styles={styles}
        {...buttonProps}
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
            <span className="text-foreground-muted group-hover/daterangedropbutton:text-inherit group-active/daterangedropbutton:text-inherit">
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
            <Show.Case when={value == null || (value[0] == null && value[1] == null)}>
              {placeholder ?? t("common.components.daterangedropbutton.button")}
            </Show.Case>
            <Show.Default>{renderLabel ? renderLabel({ value, originalNode: formattedValue }) : formattedValue}</Show.Default>
          </Show>
        </div>
      </Button>
    </Dropdown>
  );
};

const PRESENTED_PRESETS_DEFAULT: DateRangePresetItemType[] = [
  {
    key: "preset_last_7d",
    label: getI18n().t("common.components.daterangedropbutton.option.preset_last_7d"),
    value: [dayjs().subtract(7, "day").startOf("day"), dayjs().startOf("day")],
  },
  {
    key: "preset_last_30d",
    label: getI18n().t("common.components.daterangedropbutton.option.preset_last_30d"),
    value: [dayjs().subtract(30, "day").startOf("day"), dayjs().startOf("day")],
  },
  {
    key: "preset_last_90d",
    label: getI18n().t("common.components.daterangedropbutton.option.preset_last_90d"),
    value: [dayjs().subtract(90, "day").startOf("day"), dayjs().startOf("day")],
  },
  {
    key: "preset_last_180d",
    label: getI18n().t("common.components.daterangedropbutton.option.preset_last_180d"),
    value: [dayjs().subtract(180, "day").startOf("day"), dayjs().startOf("day")],
  },
];

export default Object.assign(DateRangeDropButton, {
  get PRESENTED_PRESETS_DEFAULT() {
    return produce(PRESENTED_PRESETS_DEFAULT, (draft) => draft);
  },
});
