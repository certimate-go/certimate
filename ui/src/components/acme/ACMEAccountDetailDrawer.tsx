import { startTransition, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { IconEye, IconEyeOff, IconRefresh } from "@tabler/icons-react";
import { useControllableValue, useGetState } from "ahooks";
import { App, Button, Checkbox, Divider, Drawer, Flex, Form, Input } from "antd";

import { exportKey as exportACMEAccountKey, rotateKey as rotateACMEAccountKey } from "@/api/acmeaccounts";
import CopyableInput from "@/components/CopyableInput";
import PageSection from "@/components/PageSection";
import Show from "@/components/Show";
import { type ACMEAccountModel } from "@/domain/acmeaccount";
import { caProvidersMap } from "@/domain/provider";
import { useTriggerElement } from "@/hooks";
import { unwrapErrMsg } from "@/utils/error";

export interface ACMEAccountDetailDrawerProps {
  afterClose?: () => void;
  afterDataUpdated?: (data: ACMEAccountModel) => void;
  afterDataDeleted?: () => void;
  data?: ACMEAccountModel;
  loading?: boolean;
  open?: boolean;
  trigger?: React.ReactNode;
  onOpenChange?: (open: boolean) => void;
}

const ACMEAccountDetailDrawer = ({ afterClose, afterDataUpdated, data, loading, trigger, ...props }: ACMEAccountDetailDrawerProps) => {
  const { t } = useTranslation();

  const [open, setOpen] = useControllableValue({
    defaultValue: false,
    value: props.open,
    onChange: props.onOpenChange,
  });

  const triggerEl = useTriggerElement(trigger, { onClick: () => setOpen(true) });

  return (
    <>
      {triggerEl}
      <Drawer
        afterOpenChange={(open) => !open && afterClose?.()}
        autoFocus
        destroyOnHidden
        open={open}
        loading={loading}
        placement="right"
        size="large"
        title={
          <div className="flex-1 truncate">
            {data?.id ? `${t("acme.accounts.actions.view.modal.title")} #${data.id}` : t("acme.accounts.actions.view.modal.title")}
          </div>
        }
        onClose={() => setOpen(false)}
      >
        <Show when={!!data}>
          <ACMEAccountDetailDrawerContent data={data!} afterDataUpdated={afterDataUpdated} />
        </Show>
      </Drawer>
    </>
  );
};

const ACMEAccountDetailDrawerContent = ({
  data,
  afterDataUpdated,
  // afterDataDeleted,
}: {
  data: ACMEAccountModel;
  afterDataUpdated?: (data: ACMEAccountModel) => void;
  afterDataDeleted?: () => void;
}) => {
  const { t } = useTranslation();

  const { message, notification } = App.useApp();

  const provider = caProvidersMap.get(data.ca);

  const [privkeyVisible, setPrivkeyVisible] = useState(false);
  const [privkeyValue, setPrivkeyValue] = useState<string | undefined>();
  const [privkeyLoading, setPrivkeyLoading] = useState(false);

  const [rotationVisible, setRotationVisible] = useState(false);
  const [rotationPending, setRotationPending] = useState(false);
  const [rotationChecked, setRotationChecked] = useState(false);

  // const [unregistrationVisible, setUnregistrationVisible] = useState(false);
  // const [unregistrationPending, setUnregistrationPending] = useState(false);
  // const [unregistrationChecked, setUnregistrationChecked] = useState(false);

  useEffect(() => {
    setPrivkeyVisible(false);
    setPrivkeyLoading(false);
    setPrivkeyValue(void 0);
    setRotationVisible(false);
    setRotationPending(false);
    setRotationChecked(false);
    // setUnregistrationVisible(false);
    // setUnregistrationPending(false);
    // setUnregistrationChecked(false);
  }, [data.id]);

  const handlePrivkeyShow = async () => {
    setPrivkeyLoading(true);

    try {
      const res = await exportACMEAccountKey(data.id);
      setPrivkeyValue(res.data.privateKey);
      setPrivkeyVisible(true);
    } catch (err) {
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
      afterDataUpdated?.(res.data);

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

  // const handleUnregistrationClick = () => {
  //   setUnregistrationVisible(true);
  //   setUnregistrationPending(false);
  //   setUnregistrationChecked(false);
  // };

  // const handleUnregistrationConfirm = async () => {
  //   setUnregistrationPending(true);

  //   try {
  //     await unregisterACMEAccount(data.id);
  //     afterDataDeleted?.();

  //     message.success(t("common.text.operation_succeeded"));

  //     setUnregistrationVisible(false);
  //   } catch (err) {
  //     notification.error({ title: t("common.text.request_error"), description: unwrapErrMsg(err) });
  //   } finally {
  //     setUnregistrationPending(false);
  //   }
  // };

  // const handleUnregistrationCancel = () => {
  //   setUnregistrationVisible(false);
  // };

  return (
    <>
      <Form layout="vertical">
        <Form.Item label={t("acme.accounts.props.ca")}>
          <Input placeholder="" value={provider ? t(provider.name) : data.ca} variant="filled" />
        </Form.Item>

        <Form.Item label={t("acme.accounts.props.acme_dir_url")}>
          <CopyableInput value={data.acmeDirUrl} variant="filled" />
        </Form.Item>

        <Form.Item label={t("acme.accounts.props.acme_acct_url")}>
          <CopyableInput value={data.acmeAcctUrl} variant="filled" />
        </Form.Item>

        <Form.Item label={t("acme.accounts.props.email")}>
          <CopyableInput value={data.email} variant="filled" />
        </Form.Item>

        <Form.Item label={t("acme.accounts.props.private_key")}>
          <CopyableInput.TextArea
            autoSize={{ minRows: 3, maxRows: 10 }}
            showCopy={privkeyVisible}
            suffix={
              <Button
                className="group/secretbutton"
                classNames={{
                  content: "text-foreground-muted group-hover/secretbutton:text-foreground",
                  icon: "text-foreground-muted group-hover/secretbutton:text-foreground",
                }}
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
        styles={{
          header: { padding: "0.5rem 1rem" },
          body: { padding: "1rem" },
        }}
        status="error"
        title={
          <div className="flex items-center gap-2">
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
              <Button danger disabled={!rotationChecked} loading={rotationPending} type="primary" onClick={handleRotationConfirm}>
                {t("common.button.confirm")}
              </Button>
              <Button disabled={rotationPending} onClick={handleRotationCancel}>
                {t("common.button.cancel")}
              </Button>
            </Flex>
          </>
        ) : (
          <Button className="mt-2" danger type="primary" onClick={handleRotationClick}>
            {t("acme.accounts.rotation.button")}
          </Button>
        )}
      </PageSection.Card>

      {/*
      // TODO: 注销账号，同时删除
      <PageSection.Card
        className="mt-6"
        status="error"
        title={
          <div className="flex items-center gap-2">
            <IconRefresh size="1em" />
            <span className="flex-1">{t("acme.accounts.unregistration.title")}</span>
          </div>
        }
      >
        <div dangerouslySetInnerHTML={{ __html: t("acme.accounts.unregistration.content") }}></div>

        {unregistrationVisible ? (
          <>
            <Divider />
            <Checkbox checked={unregistrationChecked} disabled={unregistrationPending} onChange={(e) => setUnregistrationChecked(e.target.checked)}>
              {t("acme.accounts.unregistration.confirm")}
            </Checkbox>
            <Flex className="mt-4" align="center" gap="small">
              <Button disabled={!unregistrationChecked} loading={unregistrationPending} danger variant="filled" onClick={handleUnregistrationConfirm}>
                {t("common.button.confirm")}
              </Button>
              <Button disabled={unregistrationPending} onClick={handleUnregistrationCancel}>
                {t("common.button.cancel")}
              </Button>
            </Flex>
          </>
        ) : (
          <Button className="mt-2" danger onClick={handleUnregistrationClick}>
            {t("acme.accounts.unregistration.button")}
          </Button>
        )}
      </PageSection.Card> */}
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
      onDataDeleted: () => setOpen(false),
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
