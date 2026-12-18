import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { IconEye, IconEyeOff, IconRefresh } from "@tabler/icons-react";
import { useControllableValue } from "ahooks";
import { App, Button, Checkbox, Divider, Drawer, Flex, Form, Input } from "antd";

import { exportKey as exportACMEAccountKey, rotateKey as rotateACMEAccountKey } from "@/api/acmeaccounts";
import CopyableInput from "@/components/CopyableInput";
import HTMLFragment from "@/components/HTMLFragment";
import PageSection from "@/components/PageSection";
import Show from "@/components/Show";
import { type ACMEAccountModel } from "@/domain/acmeaccount";
import { caProvidersMap } from "@/domain/provider";
import { useAntdDrawerWithData, useTriggerElement } from "@/hooks";
import { unwrapErrMsg } from "@/utils/error";

export interface ACMEAccountDetailDrawerProps {
  afterClose?: () => void;
  afterDataUpdated?: (data: ACMEAccountModel) => void;
  afterDataDeleted?: () => void;
  data?: ACMEAccountModel;
  loading?: boolean;
  open?: boolean;
  popupTrigger?: React.ReactNode;
  onOpenChange?: (open: boolean) => void;
}

const ACMEAccountDetailDrawer = ({ afterClose, afterDataUpdated, data, loading, popupTrigger, ...props }: ACMEAccountDetailDrawerProps) => {
  const { t } = useTranslation();

  const [open, setOpen] = useControllableValue({
    defaultValue: false,
    value: props.open,
    onChange: props.onOpenChange,
  });

  const popupTriggerEl = useTriggerElement(popupTrigger, { onClick: () => setOpen(true) });

  return (
    <>
      {popupTriggerEl}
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
            showCopy={{
              disabled: !privkeyVisible,
            }}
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
        <HTMLFragment>{t("acme.accounts.rotation.content")}</HTMLFragment>

        {rotationVisible ? (
          <>
            <Divider />
            <Checkbox checked={rotationChecked} disabled={rotationPending} onChange={(e) => setRotationChecked(e.target.checked)}>
              {t("acme.accounts.rotation.checkbox")}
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
        <HTMLFragment>{t("acme.accounts.unregistration.content")}</HTMLFragment>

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

ACMEAccountDetailDrawer.useDrawer = () => {
  type ACMEAccountDetailDrawerDataType = ACMEAccountDetailDrawerProps["data"];
  const { drawerProps, open, close } = useAntdDrawerWithData<ACMEAccountDetailDrawerDataType, ACMEAccountDetailDrawerProps>({
    shouldSafeUpdate: (newData, oldData) => {
      if (newData!.id !== oldData?.id) {
        console.warn(`[certimate] dirty data update (expected: ${oldData?.id}, actual: ${newData!.id})`);
        return false;
      }
    },
  });

  return {
    drawerProps: {
      ...drawerProps,
      afterDataDeleted: close,
    },
    open,
    close,
  };
};

export default ACMEAccountDetailDrawer;
