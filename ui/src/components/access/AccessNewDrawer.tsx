import { startTransition, useState } from "react";
import { useTranslation } from "react-i18next";
import { useControllableValue, useGetState } from "ahooks";
import { App, Button, Drawer, Flex, Form, Space } from "antd";

import AccessProviderPicker from "@/components/provider/AccessProviderPicker";
import Show from "@/components/Show";
import { type AccessModel } from "@/domain/access";
import { ACCESS_USAGES } from "@/domain/provider";
import { useTriggerElement, useZustandShallowSelector } from "@/hooks";
import { useAccessesStore } from "@/stores/access";
import { usePluginCatalogStore } from "@/stores/pluginCatalog";
import { unwrapErrMsg } from "@/utils/error";
import { applyTrimmedFormValues } from "@/utils/form";

import AccessForm, { type AccessFormProps, type AccessFormUsages, useProviderFilterByUsage } from "./AccessForm";

export interface AccessNewDrawerProps {
  afterClose?: () => void;
  afterDataCreated?: (data: AccessModel) => void;
  data?: AccessFormProps["initialValues"];
  loading?: boolean;
  open?: boolean;
  trigger?: React.ReactNode;
  usage: AccessFormUsages;
  onOpenChange?: (open: boolean) => void;
}

const AccessNewDrawer = ({ afterClose, afterDataCreated, data, loading, trigger, usage, ...props }: AccessNewDrawerProps) => {
  const { t } = useTranslation();

  const { message, notification } = App.useApp();

  const { createAccess } = useAccessesStore(useZustandShallowSelector(["createAccess"]));

  usePluginCatalogStore((state) => state.version);

  const [open, setOpen] = useControllableValue<boolean>(props, {
    valuePropName: "open",
    defaultValuePropName: "defaultOpen",
    trigger: "onOpenChange",
  });

  const triggerEl = useTriggerElement(trigger, { onClick: () => setOpen(true) });

  const providerFilter = useProviderFilterByUsage(usage);

  const [formInst] = Form.useForm();
  const [formPending, setFormPending] = useState(false);

  const submitForm = async () => {
    let formValues: AccessModel;

    setFormPending(true);
    try {
      applyTrimmedFormValues(formInst);
      formValues = await formInst.validateFields();
      formValues.reserve = usage === "ca" ? "ca" : usage === "notification" ? "notif" : void 0; // Set reserve field based on usage type
    } catch (err) {
      message.warning(t("common.errmsg.form_invalid"));

      setFormPending(false);
      throw err;
    }

    try {
      if (data?.id) {
        throw "Invalid props: `data`";
      }

      const res = await createAccess(formValues);
      afterDataCreated?.(res);
    } catch (err) {
      notification.error({ title: t("common.text.request_error"), description: unwrapErrMsg(err) });

      throw err;
    } finally {
      setFormPending(false);
    }
  };

  const fieldProvider = Form.useWatch<string>("provider", { form: formInst, preserve: true });

  const handleProviderPick = (value: string) => {
    formInst.setFieldValue("provider", value);
  };

  const handleOkClick = async () => {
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
        afterOpenChange={(open) => !open && afterClose?.()}
        autoFocus
        destroyOnHidden
        footer={
          !loading &&
          !!fieldProvider && (
            <Flex align="center" justify="end" gap="small">
              <Button disabled={formPending} onClick={handleCancelClick}>
                {t("common.button.cancel")}
              </Button>
              <Space.Compact>
                <Button disabled={!fieldProvider} loading={formPending} type="primary" onClick={handleOkClick}>
                  {t("common.button.submit")}
                </Button>
              </Space.Compact>
            </Flex>
          )
        }
        loading={loading}
        open={open}
        size="large"
        title={<div className="flex-1 truncate">{t(`access.actions.create.modal.title`)}</div>}
        onClose={handleCancelClick}
      >
        <Show when={!fieldProvider && !data?.provider}>
          <AccessProviderPicker
            gap="large"
            placeholder={t("access.form.provider.search.placeholder")}
            showOptionTags={
              usage == null ||
              (usage === "dns-hosting" ? { ["builtin"]: true, [ACCESS_USAGES.DNS]: true, [ACCESS_USAGES.HOSTING]: true } : { ["builtin"]: true })
            }
            showSearch
            onFilter={providerFilter}
            onSelect={handleProviderPick}
          />
        </Show>

        <div style={{ display: fieldProvider || data?.provider ? "block" : "none" }}>
          <AccessForm disabled={formPending} initialValues={data} form={formInst} fresh={true} usage={usage} />
        </div>
      </Drawer>
    </>
  );
};

const useDrawer = () => {
  type DataType = AccessNewDrawerProps["data"];
  const [data, setData, getData] = useGetState<DataType>();
  const [loading, setLoading] = useState<boolean>();
  const [open, setOpen] = useState(false);

  const onOpenChange = (open: boolean) => {
    setOpen(open);
  };

  return {
    drawerProps: {
      afterClose: () => {
        startTransition(() => {
          if (!open) {
            setData(void 0);
            setLoading(void 0);
          }
        });
      },
      data,
      loading,
      open,
      onOpenChange,
    },

    open: ({ data, loading }: { data: NonNullable<DataType>; loading?: boolean }) => {
      setData(data);
      setLoading(loading);
      setOpen(true);

      return {
        safeUpdate: ({ data, loading }: { data?: NonNullable<DataType>; loading?: boolean }) => {
          if (data != null) {
            if (data.id !== getData()?.id) {
              console.warn(`[certimate] dirty data update (expected: ${getData()?.id}, actual: ${data.id})`);
              return;
            }
            setData(data);
          }

          if (loading != null) {
            setLoading(loading);
          }
        },
      };
    },
    close: () => {
      setOpen(false);
    },
  };
};

AccessNewDrawer.useDrawer = useDrawer;

export default AccessNewDrawer;
