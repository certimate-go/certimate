import { startTransition, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { IconEye, IconEyeOff, IconX } from "@tabler/icons-react";
import { useControllableValue, useGetState } from "ahooks";
import { App, Button, Drawer, Flex, Form, Input } from "antd";

import { ClientResponseError } from "pocketbase";
import { exportKey as exportACMEAccountKey } from "@/api/acmeaccounts";
import Show from "@/components/Show";
import { type ACMEAccountModel } from "@/domain/acmeaccount";
import { caProvidersMap } from "@/domain/provider";
import { useTriggerElement } from "@/hooks";
import { unwrapErrMsg } from "@/utils/error";

export interface ACMEAccountDetailDrawerProps {
  afterClose?: () => void;
  data?: ACMEAccountModel;
  loading?: boolean;
  open?: boolean;
  trigger?: React.ReactNode;
  onOpenChange?: (open: boolean) => void;
}

const ACMEAccountDetailDrawer = ({ afterClose, data, loading, trigger, ...props }: ACMEAccountDetailDrawerProps) => {
  const { t } = useTranslation();

  const [open, setOpen] = useControllableValue<boolean>(props, {
    valuePropName: "open",
    defaultValuePropName: "defaultOpen",
    trigger: "onOpenChange",
  });

  const triggerEl = useTriggerElement(trigger, { onClick: () => setOpen(true) });

  return (
    <>
      {triggerEl}
      <Drawer
        afterOpenChange={(open) => !open && afterClose?.()}
        autoFocus
        closeIcon={false}
        destroyOnHidden
        open={open}
        loading={loading}
        placement="right"
        size="large"
        title={
          <Flex align="center" justify="space-between" gap="small">
            <div className="flex-1 truncate">
              {data?.id ? `${t("acme.accounts.actions.view.modal.title")} #${data.id}` : t("acme.accounts.actions.view.modal.title")}
            </div>
            <Button
              className="ant-drawer-close"
              style={{ marginInline: 0 }}
              icon={<IconX size="1.25em" />}
              size="small"
              type="text"
              onClick={() => setOpen(false)}
            />
          </Flex>
        }
        onClose={() => setOpen(false)}
      >
        <Show when={!!data}>
          <ACMEAccountDetailDrawerContent data={data!} />
        </Show>
      </Drawer>
    </>
  );
};

const ACMEAccountDetailDrawerContent = ({ data }: { data: ACMEAccountModel }) => {
  const { t } = useTranslation();

  const { notification } = App.useApp();

  const provider = caProvidersMap.get(data.ca);

  const [privkeyVisible, setPrivkeyVisible] = useState(false);
  const [privkeyValue, setPrivkeyValue] = useState<string | undefined>();
  const [privkeyLoading, setPrivkeyLoading] = useState(false);

  // const [rotationPending, setRotationPending] = useState(false);
  // const [rorationChecked, setRorationChecked] = useState(false);

  useEffect(() => {
    setPrivkeyVisible(false);
    setPrivkeyLoading(false);
    setPrivkeyValue(void 0);
    // setRotationPending(false);
    // setRorationChecked(false);
  }, [data.id]);

  const handlePrivkeyShow = async () => {
    setPrivkeyLoading(true);

    try {
      const res = await exportACMEAccountKey(data.id);
      setPrivkeyValue(res.data.privateKey.trim());
      setPrivkeyVisible(true);
    } catch (err) {
      if (err instanceof ClientResponseError && err.isAbort) {
        return;
      }

      console.error(err);
      notification.error({ title: t("common.text.request_error"), description: unwrapErrMsg(err) });

      throw err;
    } finally {
      setPrivkeyLoading(false);
    }
  };

  const handlePrivkeyHide = () => {
    setPrivkeyValue(void 0);
    setPrivkeyVisible(false);
  };

  // const handlePrivkeyRotate = () => {
  //   setPrivkeyState("rotating");
  // };

  // const handleRotationConfirm = () => {
  //   alert("TODO: ");
  // };

  // const handleRotationCancel = () => {
  //   alert("TODO: ");
  // };

  return (
    <>
      <Form layout="vertical">
        <Form.Item label={t("acme.accounts.props.ca")}>
          <Input placeholder="" value={provider ? t(provider.name) : data.ca} variant="filled" />
        </Form.Item>

        <Form.Item label={t("acme.accounts.props.email")}>
          <Input placeholder="" value={data.email} variant="filled" />
        </Form.Item>

        <Form.Item label={t("acme.accounts.props.acme_dir_url")}>
          <Input placeholder="" value={data.acmeDirUrl} variant="filled" />
        </Form.Item>

        <Form.Item label={t("acme.accounts.props.acme_acct_url")}>
          <Input placeholder="" value={data.acmeAcctUrl} variant="filled" />
        </Form.Item>

        <Form.Item label={t("acme.accounts.props.private_key")} hidden>
          <Show>
            <Show.Case when={privkeyVisible}>
              <div className="relative">
                <Input.TextArea autoSize={{ minRows: 5, maxRows: 5 }} placeholder="" readOnly value={privkeyValue} variant="filled" />
                <div className="absolute top-1 right-4 z-1">
                  <Button icon={<IconEyeOff size="1.25em" />} size="small" type="text" onClick={handlePrivkeyHide} />
                </div>
              </div>
            </Show.Case>
            <Show.Default>
              <div className="relative">
                <Input value="**********" variant="filled" />
                <div className="absolute top-1 right-4 z-1">
                  <Button icon={<IconEye size="1.25em" />} loading={privkeyLoading} size="small" type="text" onClick={handlePrivkeyShow} />
                </div>
              </div>
            </Show.Default>
          </Show>
        </Form.Item>
      </Form>
    </>
  );
};

const useDrawer = () => {
  type DataType = ACMEAccountDetailDrawerProps["data"];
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

ACMEAccountDetailDrawer.useDrawer = useDrawer;

export default ACMEAccountDetailDrawer;
