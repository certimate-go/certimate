import { startTransition, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { IconEye, IconEyeOff, IconRefresh, IconX } from "@tabler/icons-react";
import { useControllableValue, useGetState } from "ahooks";
import { App, Button, Checkbox, Divider, Drawer, Flex, Form, Input } from "antd";

import { ClientResponseError } from "pocketbase";
import { exportKey as exportACMEAccountKey, rotateKey as rotateACMEAccountKey } from "@/api/acmeaccounts";
import CopyableText from "@/components/CopyableText";
import PageSection from "@/components/PageSection";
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
  onDataUpdate?: (data: ACMEAccountModel) => void;
  onOpenChange?: (open: boolean) => void;
}

const ACMEAccountDetailDrawer = ({ afterClose, data, loading, trigger, onDataUpdate, ...props }: ACMEAccountDetailDrawerProps) => {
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
          <ACMEAccountDetailDrawerContent data={data!} onDataUpdate={onDataUpdate} />
        </Show>
      </Drawer>
    </>
  );
};

const ACMEAccountDetailDrawerContent = ({ data, onDataUpdate }: { data: ACMEAccountModel; onDataUpdate?: (data: ACMEAccountModel) => void }) => {
  const { t } = useTranslation();

  const { message, notification } = App.useApp();

  const provider = caProvidersMap.get(data.ca);

  const [privkeyVisible, setPrivkeyVisible] = useState(false);
  const [privkeyValue, setPrivkeyValue] = useState<string | undefined>();
  const [privkeyLoading, setPrivkeyLoading] = useState(false);

  const [rotationVisible, setRotationVisible] = useState(false);
  const [rotationPending, setRotationPending] = useState(false);
  const [rotationChecked, setRotationChecked] = useState(false);

  useEffect(() => {
    setPrivkeyVisible(false);
    setPrivkeyLoading(false);
    setPrivkeyValue(void 0);
    setRotationVisible(false);
    setRotationPending(false);
    setRotationChecked(false);
  }, [data.id]);

  const handlePrivkeyShow = async () => {
    setPrivkeyLoading(true);

    try {
      const res = await exportACMEAccountKey(data.id);
      setPrivkeyValue(res.data.privateKey);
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

  const handleRotationClick = () => {
    setRotationVisible(true);
    setRotationPending(false);
    setRotationChecked(false);
  };

  const handleRotationConfirm = async () => {
    setRotationPending(true);

    try {
      const res = await rotateACMEAccountKey(data.id);
      onDataUpdate?.(res.data);

      message.success(t("common.text.operation_succeeded"));

      setRotationVisible(false);

      if (privkeyVisible) {
        setPrivkeyValue(res.data.privateKey);
      }
    } catch (err) {
      notification.error({ title: t("common.text.request_error"), description: unwrapErrMsg(err) });
    } finally {
      setRotationPending(false);
    }
  };

  const handleRotationCancel = () => {
    setRotationVisible(false);
  };

  return (
    <>
      <Form layout="vertical">
        <Form.Item label={t("acme.accounts.props.ca")}>
          <Input placeholder="" value={provider ? t(provider.name) : data.ca} variant="filled" />
        </Form.Item>

        <Form.Item label={t("acme.accounts.props.email")}>
          <CopyableText value={data.email} variant="filled" />
        </Form.Item>

        <Form.Item label={t("acme.accounts.props.acme_dir_url")}>
          <CopyableText value={data.acmeDirUrl} variant="filled" />
        </Form.Item>

        <Form.Item label={t("acme.accounts.props.acme_acct_url")}>
          <CopyableText value={data.acmeAcctUrl} variant="filled" />
        </Form.Item>

        <Form.Item label={t("acme.accounts.props.private_key")}>
          <CopyableText.Area
            autoSize={{ minRows: 3, maxRows: 10 }}
            showCopy={privkeyVisible}
            suffix={
              <Button
                icon={privkeyVisible ? <IconEyeOff size="1.25em" /> : <IconEye size="1.25em" />}
                loading={privkeyLoading}
                size="small"
                type="text"
                onClick={privkeyVisible ? handlePrivkeyHide : handlePrivkeyShow}
              />
            }
            suffixPlacement="end"
            value={privkeyVisible ? privkeyValue! : "•".repeat(10)}
            variant="filled"
          />
        </Form.Item>
      </Form>

      <PageSection.Card
        className="mt-6"
        status="error"
        title={
          <div className="flex items-center gap-2 text-error">
            <IconRefresh size="1em" />
            <span className="flex-1">{t("acme.accounts.rotation.title")}</span>
          </div>
        }
      >
        <div dangerouslySetInnerHTML={{ __html: t("acme.accounts.rotation.content") }}></div>

        {rotationVisible ? (
          <>
            <Divider />
            <Checkbox checked={rotationChecked} disabled={rotationPending} onChange={(e) => setRotationChecked(e.target.checked)}>
              {t("acme.accounts.rotation.confirm")}
            </Checkbox>
            <Flex className="mt-4" align="center" gap="small">
              <Button disabled={!rotationChecked} loading={rotationPending} danger variant="filled" onClick={handleRotationConfirm}>
                {t("common.button.confirm")}
              </Button>
              <Button disabled={rotationPending} onClick={handleRotationCancel}>
                {t("common.button.cancel")}
              </Button>
            </Flex>
          </>
        ) : (
          <Button className="mt-2" danger onClick={handleRotationClick}>
            {t("acme.accounts.rotation.button")}
          </Button>
        )}
      </PageSection.Card>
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
