import { useContext, useEffect } from "react";
import { useTranslation } from "react-i18next";
import { IconBraces, IconChevronDown, IconLink } from "@tabler/icons-react";
import { Form, type FormItemProps } from "antd";

import { coversField, isProviderField } from "@/domain/workflowTemplate";

import { TemplateFieldContext } from "./_context";

type Props = FormItemProps & {
  // Composite fields put the label on the parent and the name on a noStyle child.
  parameterField?: FormItemProps["name"];
  parameterTitle?: string;
};

/** Opt a field into template binding without changing its ordinary form behavior. */
export default function TemplateFormItem({ parameterField, parameterTitle, ...props }: Props) {
  const ctx = useContext(TemplateFieldContext);
  const { t } = useTranslation();
  const name = parameterField ?? props.name;
  const field = Array.isArray(name) ? name.join(".") : String(name ?? "");
  const title = parameterTitle ?? (typeof props.label === "string" ? props.label : field);
  const register = ctx?.register;
  useEffect(() => {
    if (field && !props.hidden) return register?.(field);
  }, [register, field, props.hidden]);
  if (!ctx || !field || props.hidden) return <Form.Item {...props} />;
  const bound = ctx.bindings.find((b) => coversField(b.field, field));
  const param = bound?.param;
  const open = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    ctx.open({ field, title });
  };
  const inline = !!parameterField || !props.label;
  const action = (
    <button
      type="button"
      className={`${inline ? "ms-2" : "absolute inset-e-0 top-0"} inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-sm border-0 bg-transparent px-1 py-0.5 align-middle text-xs font-normal text-foreground-muted hover:bg-primary/10 hover:text-primary focus-visible:text-primary`}
      onClick={open}
      aria-label={t("workflow.template.editor.bind_field", { field: title })}
    >
      <IconBraces size="1.15em" />
      {t("workflow.template.editor.bind")}
    </button>
  );
  // Keep the original field registered while editing so that switching back to a
  // fixed value restores the control and its unsaved value even with preserve=false.
  return (
    <div className={inline || bound ? "relative" : "relative [&_.ant-form-item-label]:pe-24"}>
      <Form.Item
        {...props}
        hidden={!!bound}
        label={
          bound ? undefined : inline ? (
            <>
              {props.label}
              {action}
            </>
          ) : (
            props.label
          )
        }
      />
      {!bound && !inline && action}
      {param && bound.field === field && (
        <Form.Item label={title} extra={isProviderField(field) ? t("workflow.template.editor.provider") : undefined}>
          <button
            type="button"
            onClick={open}
            className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg border border-solid border-neutral-300 bg-transparent px-2 py-1 text-start hover:border-primary dark:border-neutral-600"
            aria-label={t("workflow.template.editor.edit_field", { field: title, name: param.title })}
          >
            <span className="flex min-w-0 items-center gap-1.5 rounded-sm bg-primary/10 px-2 py-0.5 font-medium text-primary">
              <IconBraces className="shrink-0" size="1.05em" />
              <span className="truncate">{param.title}</span>
            </span>
            <span className="flex shrink-0 items-center gap-1 text-xs text-foreground-muted">
              {param.bindings.length > 1 && (
                <>
                  <IconLink size="1.15em" />
                  {param.bindings.length} ·{" "}
                </>
              )}
              {t("workflow.template.editor.at_creation")}
              <IconChevronDown size="1.2em" />
            </span>
          </button>
        </Form.Item>
      )}
    </div>
  );
}
