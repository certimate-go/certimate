import { useTranslation } from "react-i18next";
import { useControllableValue } from "ahooks";
import { Button, Drawer, type DrawerProps, Flex, Form, type FormProps, type ModalProps } from "antd";

import { useAntdForm, useTriggerElement } from "@/hooks";

export interface DrawerFormProps<T extends NonNullable<unknown> = any> extends Omit<FormProps<T>, "title" | "onFinish"> {
  className?: string;
  style?: React.CSSProperties;
  children?: React.ReactNode;
  cancelButtonProps?: ModalProps["cancelButtonProps"];
  cancelText?: ModalProps["cancelText"];
  defaultOpen?: boolean;
  drawerProps?: Omit<DrawerProps, "defaultOpen" | "forceRender" | "open" | "title" | "width" | "onOpenChange">;
  okButtonProps?: ModalProps["okButtonProps"];
  okText?: ModalProps["okText"];
  open?: boolean;
  title?: React.ReactNode;
  trigger?: React.ReactNode;
  onFinish?: (values: T) => unknown | Promise<unknown>;
  onOpenChange?: (open: boolean) => void;
}

/**
 * 抽屉表单组件。
 * 基于 `antd.Drawer` 和 `antd.Form` 二次封装，以减少样板代码。
 * @param {DrawerFormProps<T>} props
 * @returns
 */
const DrawerForm = <T extends NonNullable<unknown> = any>({
  className,
  style,
  children,
  cancelText,
  cancelButtonProps = {},
  form,
  drawerProps = {},
  okText,
  okButtonProps = {},
  title,
  trigger,
  onFinish,
  ...props
}: DrawerFormProps<T>) => {
  const { t } = useTranslation();

  const [open, setOpen] = useControllableValue<boolean>(props, {
    valuePropName: "open",
    defaultValuePropName: "defaultOpen",
    trigger: "onOpenChange",
  });

  const triggerEl = useTriggerElement(trigger, {
    onClick: () => {
      setOpen(true);
    },
  });

  const {
    form: formInst,
    formPending,
    formProps,
    submit: submitForm,
  } = useAntdForm({
    form,
    onSubmit: (values) => {
      return onFinish?.(values);
    },
  });

  const mergedFormProps: FormProps = {
    clearOnDestroy: drawerProps?.destroyOnHidden ? true : void 0,
    ...formProps,
    ...props,
  };

  const mergedDrawerProps: DrawerProps = {
    ...drawerProps,
    closeIcon: false,
    mask:
      drawerProps.mask === false
        ? false
        : drawerProps.mask === true || drawerProps.mask == null
          ? { closable: !formPending }
          : {
              ...drawerProps.mask,
              closable: drawerProps.mask.closable ?? !formPending,
            },
    onClose: async (e) => {
      if (formPending) return;

      // 关闭 Drawer 时 Promise.reject 阻止关闭
      await drawerProps?.onClose?.(e);
      setOpen(false);

      if (!mergedFormProps.preserve) {
        formInst.resetFields();
      }
    },
  };

  const handleOkClick = async () => {
    // 提交表单返回 Promise.reject 时不关闭 Drawer
    await submitForm();

    setOpen(false);
  };

  const handleCancelClick = () => {
    if (formPending) return;

    setOpen(false);
  };

  return (
    <>
      {triggerEl}

      <Drawer
        {...mergedDrawerProps}
        footer={
          <Flex align="center" justify="end" gap="small">
            <Button {...cancelButtonProps} onClick={handleCancelClick}>
              {cancelText ?? t("common.button.cancel")}
            </Button>
            <Button {...okButtonProps} type="primary" loading={formPending} onClick={handleOkClick}>
              {okText ?? t("common.button.ok")}
            </Button>
          </Flex>
        }
        forceRender
        open={open}
        title={title}
      >
        <Form className={className} style={style} {...mergedFormProps} form={formInst}>
          {children}
        </Form>
      </Drawer>
    </>
  );
};

export default DrawerForm;
