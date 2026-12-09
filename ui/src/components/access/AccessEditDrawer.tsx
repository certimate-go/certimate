import { startTransition, useState } from "react";
import { useTranslation } from "react-i18next";
import { IconChevronDown } from "@tabler/icons-react";
import { useControllableValue, useGetState } from "ahooks";
import { App, Button, Drawer, Dropdown, Flex, Form, Space } from "antd";

import { testPushNotification } from "@/api/notifications";
import Show from "@/components/Show";
import { type AccessModel } from "@/domain/access";
import { useTriggerElement, useZustandShallowSelector } from "@/hooks";
import { useAccessesStore } from "@/stores/access";
import { usePluginCatalogStore } from "@/stores/pluginCatalog";
import { unwrapErrMsg } from "@/utils/error";
import { applyTrimmedFormValues } from "@/utils/form";

import AccessForm, { type AccessFormProps, type AccessFormUsages } from "./AccessForm";
import AccessTestResultPanel from "./AccessTestResultPanel";
import useAccessConnectionTest from "./useAccessConnectionTest";

export interface AccessEditDrawerProps {
  afterClose?: () => void;
  afterDataUpdated?: (data: AccessModel) => void;
  data?: AccessFormProps["initialValues"];
  loading?: boolean;
  open?: boolean;
  trigger?: React.ReactNode;
  usage: AccessFormUsages;
  onOpenChange?: (open: boolean) => void;
}

const AccessEditDrawer = ({ afterDataUpdated, data, loading, trigger, usage, ...props }: AccessEditDrawerProps) => {
  const { t } = useTranslation();

  const { message, notification } = App.useApp();

  const { updateAccess } = useAccessesStore(useZustandShallowSelector(["updateAccess"]));

  usePluginCatalogStore((state) => state.version);

  const [open, setOpen] = useControllableValue<boolean>(props, {
    valuePropName: "open",
    defaultValuePropName: "defaultOpen",
    trigger: "onOpenChange",
  });

  const triggerEl = useTriggerElement(trigger, { onClick: () => setOpen(true) });

  const [formInst] = Form.useForm();
  const [formPending, setFormPending] = useState(false);
  const [formChanged, setFormChanged] = useState(false);

  const submitForm = async () => {
    let formValues: AccessModel;

    setFormPending(true);
    try {
      applyTrimmedFormValues(formInst);
      formValues = await formInst.validateFields();
      formValues.reserve = usage === "ca" ? "ca" : usage === "notification" ? "notif" : void 0;
    } catch (err) {
      message.warning(t("common.errmsg.form_invalid"));

      setFormPending(false);
      throw err;
    }

    try {
      if (!data?.id) {
        throw "Invalid props: `data`";
      }

      const res = await updateAccess({ ...data, ...formValues });
      afterDataUpdated?.(res);
    } catch (err) {
      notification.error({ title: t("common.text.request_error"), description: unwrapErrMsg(err) });

      throw err;
    } finally {
      setFormPending(false);
    }
  };

  const fieldProvider = Form.useWatch<string>("provider", { form: formInst, preserve: true });

  const [isTesting, setIsTesting] = useState(false); // TODO: 合并通知渠道测试与普通授权测试
  const connTest = useAccessConnectionTest({
    enabled: usage !== "notification",
    formInst,
    mode: "update",
    provider: fieldProvider,
    recordId: data?.id,
  });

  const afterClose = () => {
    setFormPending(false);
    setFormChanged(false);
    setIsTesting(false);
    connTest.reset();
    props.afterClose?.();
  };

  const handleFormChange: AccessFormProps["onFormValuesChange"] = (changedValues) => {
    setFormChanged(true);

    if (changedValues && ("config" in changedValues || "provider" in changedValues)) {
      connTest.notifyConnectionConfigChanged();
    }
  };

  const handleOkClick = async () => {
    await submitForm();
    setOpen(false);
  };

  const handleOkAndContinueClick = async () => {
    await submitForm();
    message.success(t("common.text.saved"));
  };

  const handleCancelClick = () => {
    if (formPending) return;

    setOpen(false);
  };

  const handleTestPushClick = async () => {
    setIsTesting(true);

    try {
      await formInst.validateFields();
    } catch {
      setIsTesting(false);
      return;
    }

    try {
      await testPushNotification({ provider: fieldProvider, accessId: data!.id });
      message.success(t("common.text.operation_succeeded"));
    } catch (err) {
      notification.error({ title: t("common.text.request_error"), description: unwrapErrMsg(err) });
    } finally {
      setIsTesting(false);
    }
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
            <Flex align="center" justify="space-between" gap="small">
              <Show>
                <Show.Case when={usage === "notification"}>
                  <Button className="max-sm:invisible" disabled={formChanged} loading={isTesting} onClick={handleTestPushClick}>
                    {t("access.actions.test_notify.button")}
                  </Button>
                </Show.Case>
                <Show.Case when={connTest.supported}>
                  <Button className="max-sm:invisible" disabled={formChanged} loading={connTest.testing} onClick={connTest.run}>
                    {t("access.actions.test_conn.button")}
                  </Button>
                </Show.Case>
              </Show>

              <Flex className="flex-1" align="center" justify="end" gap="small">
                <Button disabled={isTesting} onClick={handleCancelClick}>
                  {t("common.button.cancel")}
                </Button>
                <Space.Compact>
                  <Button disabled={isTesting} loading={formPending} type="primary" onClick={handleOkClick}>
                    {t("common.button.save")}
                  </Button>
                  <Dropdown
                    menu={{
                      items: [
                        {
                          key: "save_and_continue",
                          label: t("common.button.save_and_continue"),
                          onClick: handleOkAndContinueClick,
                        },
                      ],
                    }}
                    placement="bottomRight"
                    trigger={["click"]}
                  >
                    <Button disabled={formPending || isTesting || loading} icon={<IconChevronDown size="1.25em" />} type="primary" />
                  </Dropdown>
                </Space.Compact>
              </Flex>
            </Flex>
          )
        }
        loading={loading}
        open={open}
        size="large"
        title={<div className="flex-1 truncate">{data?.id ? `${t("access.actions.edit.modal.title")} #${data.id}` : t("access.actions.edit.modal.title")}</div>}
        onClose={handleCancelClick}
      >
        <AccessForm disabled={formPending} form={formInst} fresh={false} initialValues={data} usage={usage} onFormValuesChange={handleFormChange} />

        {connTest.result ? <AccessTestResultPanel className="mt-4" result={connTest.result} /> : null}
      </Drawer>
    </>
  );
};

const useDrawer = () => {
  type DataType = AccessEditDrawerProps["data"];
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

AccessEditDrawer.useDrawer = useDrawer;

export default AccessEditDrawer;
