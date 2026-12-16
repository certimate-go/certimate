import { useControllableValue } from "ahooks";
import { Form, type FormProps, Modal, type ModalProps } from "antd";

import { useAntdForm, useTriggerElement } from "@/hooks";

export interface ModalFormProps<T extends NonNullable<unknown> = any> extends Omit<FormProps<T>, "title" | "onFinish"> {
  className?: string;
  style?: React.CSSProperties;
  children?: React.ReactNode;
  cancelButtonProps?: ModalProps["cancelButtonProps"];
  cancelText?: ModalProps["cancelText"];
  defaultOpen?: boolean;
  modalProps?: Omit<
    ModalProps,
    | "cancelButtonProps"
    | "cancelText"
    | "confirmLoading"
    | "defaultOpen"
    | "forceRender"
    | "okButtonProps"
    | "okText"
    | "okType"
    | "open"
    | "title"
    | "width"
    | "onCancel"
    | "onOk"
    | "onOpenChange"
  >;
  okButtonProps?: ModalProps["okButtonProps"];
  okText?: ModalProps["okText"];
  open?: boolean;
  popupTrigger?: React.ReactNode;
  title?: ModalProps["title"];
  width?: ModalProps["width"];
  onFinish?: (values: T) => unknown | Promise<unknown>;
  onOpenChange?: (open: boolean) => void;
}

/**
 * 模态框表单组件。
 * 基于 `antd.Modal` 和 `antd.Form` 二次封装，以减少样板代码。
 * @param {ModalFormProps<T>} props
 * @returns
 */
const ModalForm = <T extends NonNullable<unknown> = any>({
  className,
  style,
  children,
  cancelButtonProps = {},
  cancelText,
  form,
  modalProps = {},
  okButtonProps = {},
  okText,
  title,
  popupTrigger,
  width,
  onFinish,
  ...props
}: ModalFormProps<T>) => {
  const [open, setOpen] = useControllableValue<boolean>(props, {
    valuePropName: "open",
    defaultValuePropName: "defaultOpen",
    trigger: "onOpenChange",
  });

  const popupTriggerEl = useTriggerElement(popupTrigger, { onClick: () => setOpen(true) });

  const {
    form: formInst,
    formProps,
    pending,
    submit: submitForm,
  } = useAntdForm({
    form,
    onSubmit: (values) => {
      return onFinish?.(values);
    },
  });

  const mergedFormProps: FormProps = {
    clearOnDestroy: modalProps?.destroyOnHidden ? true : void 0,
    ...formProps,
    ...props,
  };

  const mergedModalProps: ModalProps = {
    ...modalProps,
    mask:
      modalProps.mask === false
        ? false
        : modalProps.mask === true || modalProps.mask == null
          ? { closable: !pending }
          : {
              ...modalProps.mask,
              closable: modalProps.mask.closable ?? !pending,
            },
    afterClose: () => {
      if (!mergedFormProps.preserve) {
        formInst.resetFields();
      }

      modalProps?.afterClose?.();
    },
  };

  const handleOkClick = async () => {
    // 提交表单返回 Promise.reject 时不关闭 Modal
    await submitForm();
    setOpen(false);
  };

  const handleCancelClick = () => {
    if (pending) return;

    setOpen(false);
  };

  return (
    <>
      {popupTriggerEl}

      <Modal
        {...mergedModalProps}
        cancelButtonProps={cancelButtonProps}
        cancelText={cancelText}
        confirmLoading={pending}
        forceRender
        okButtonProps={okButtonProps}
        okText={okText}
        okType="primary"
        open={open}
        title={title}
        width={width}
        onOk={handleOkClick}
        onCancel={handleCancelClick}
      >
        <div className="py-3">
          <Form className={className} style={style} {...mergedFormProps} form={formInst}>
            {children}
          </Form>
        </div>
      </Modal>
    </>
  );
};

export default ModalForm;
