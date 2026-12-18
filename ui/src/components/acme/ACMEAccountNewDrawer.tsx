import { useTranslation } from "react-i18next";
import { useControllableValue, useMount } from "ahooks";
import { App, Button, Drawer, Flex, Form, Input, Select } from "antd";
import { createSchemaFieldRule } from "antd-zod";
import { z } from "zod";

import { create as createACMEAccount } from "@/api/acmeaccounts";
import FileTextArea from "@/components/FileTextArea";
import HTMLFragment from "@/components/HTMLFragment";
import Show from "@/components/Show";
import Tips from "@/components/Tips";
import { type ACMEAccountModel } from "@/domain/acmeaccount";
import { CA_PROVIDERS, caProvidersMap } from "@/domain/provider";
import { useAntdDrawerWithData, useAntdForm, useTriggerElement, useZustandShallowSelector } from "@/hooks";
import { useSSLProviderSettingsStore } from "@/stores/settings";
import { unwrapErrMsg } from "@/utils/error";
import { matchSearchOption } from "@/utils/search";

export interface ACMEAccountNewDrawerProps {
  afterClose?: () => void;
  afterDataCreated?: (data: ACMEAccountModel) => void;
  data?: Nullish<MaybeModelRecord<ACMEAccountModel>>;
  loading?: boolean;
  open?: boolean;
  popupTrigger?: React.ReactNode;
  onOpenChange?: (open: boolean) => void;
}

const ACMEAccountNewDrawer = ({ afterClose, afterDataCreated, data, loading, popupTrigger, ...props }: ACMEAccountNewDrawerProps) => {
  const { t } = useTranslation();

  const { message, notification } = App.useApp();

  const { settings, loadSettings } = useSSLProviderSettingsStore(useZustandShallowSelector(["settings", "loadSettings"]));
  useMount(() => loadSettings());

  const [open, setOpen] = useControllableValue({
    value: props.open,
    defaultValue: false,
    onChange: props.onOpenChange,
  });

  const popupTriggerEl = useTriggerElement(popupTrigger, { onClick: () => setOpen(true) });

  const formSchema = z
    .object({
      ca: z.string().nonempty(),
      acmeDirUrl: z.string().nullish(),
      email: z.union([z.email(), z.literal("")]).nullish(),
      privateKey: z.string().nonempty(),
    })
    .superRefine((values, ctx) => {
      if (values.ca === CA_PROVIDERS.ACMECA) {
        const scAcmeDirUrl = z.url().nonempty();
        const spAcmeDirUrl = scAcmeDirUrl.safeParse(values.acmeDirUrl);
        if (!spAcmeDirUrl.success) {
          ctx.addIssue({
            code: "custom",
            message: z.treeifyError(spAcmeDirUrl.error).errors.join(),
            path: ["acmeDirUrl"],
          });
        }
      }
    });
  const formRule = createSchemaFieldRule(formSchema);
  const {
    form: formInst,
    formProps,
    pending,
  } = useAntdForm<z.infer<typeof formSchema>>({
    initialValues: data,
    onSubmit: async (values) => {
      if (data?.id) {
        throw "Invalid props: `data`";
      }

      try {
        const res = await createACMEAccount({
          privateKey: values.privateKey,
          ca: values.ca,
          acmeDirUrl: values.acmeDirUrl || undefined,
          email: values.email || undefined,
        });
        afterDataCreated?.(res.data);

        message.success(t("common.text.operation_succeeded"));
      } catch (err) {
        notification.error({ title: t("common.text.request_error"), description: unwrapErrMsg(err) });
      }
    },
  });

  const fieldCA = Form.useWatch("ca", formInst);

  const handleCAChange = (value: string) => {
    if (value === CA_PROVIDERS.ACMECA) {
      formInst.setFieldValue("acmeDirUrl", settings.configs[CA_PROVIDERS.ACMECA]?.acmeDirUrl as string);
    }
  };

  const handleCancelClick = () => {
    if (pending) return;

    setOpen(false);
  };

  const handleOkClick = async () => {
    formInst.submit();
  };

  return (
    <>
      {popupTriggerEl}
      <Drawer
        afterOpenChange={(open) => !open && afterClose?.()}
        autoFocus
        destroyOnHidden
        footer={
          !loading && (
            <Flex align="center" justify="end" gap="small">
              <Button disabled={pending} onClick={handleCancelClick}>
                {t("common.button.cancel")}
              </Button>
              <Button loading={pending} type="primary" onClick={handleOkClick}>
                {t("common.button.submit")}
              </Button>
            </Flex>
          )
        }
        loading={loading}
        open={open}
        placement="right"
        size="large"
        title={<div className="flex-1 truncate">{t("acme.accounts.actions.create.modal.title")}</div>}
        onClose={handleCancelClick}
      >
        <Form {...formProps} form={formInst} disabled={pending} layout="vertical">
          <Form.Item>
            <Tips>
              <HTMLFragment>{t("acme.accounts.form.guide")}</HTMLFragment>
            </Tips>
          </Form.Item>

          <Form.Item name="ca" label={t("acme.accounts.form.ca.label")} rules={[formRule]}>
            <Select
              options={Array.from(caProvidersMap.values()).map((p) => ({
                value: p.type,
                label: t(p.name),
              }))}
              showSearch={{
                filterOption: (inputValue, option) => matchSearchOption(inputValue, option!),
                optionFilterProp: "label",
              }}
              placeholder={t("acme.accounts.form.ca.placeholder")}
              onChange={handleCAChange}
            />
          </Form.Item>

          <Show when={fieldCA === CA_PROVIDERS.ACMECA}>
            <Form.Item name="acmeDirUrl" label={t("acme.accounts.form.acme_dir_url.label")} rules={[formRule]}>
              <Input type="url" placeholder={t("acme.accounts.form.acme_dir_url.placeholder")} />
            </Form.Item>
          </Show>

          <Form.Item name="email" label={t("acme.accounts.form.email.label")} extra={t("acme.accounts.form.email.help")} rules={[formRule]}>
            <Input type="email" placeholder={t("acme.accounts.form.email.placeholder")} />
          </Form.Item>

          <Form.Item name="privateKey" label={t("acme.accounts.form.private_key.label")} rules={[formRule]}>
            <FileTextArea autoSize={{ minRows: 3, maxRows: 10 }} placeholder={t("acme.accounts.form.private_key.placeholder")} />
          </Form.Item>
        </Form>
      </Drawer>
    </>
  );
};

ACMEAccountNewDrawer.useDrawer = () => {
  type ACMEAccountNewDrawerDataType = ACMEAccountNewDrawerProps["data"];
  return useAntdDrawerWithData<ACMEAccountNewDrawerDataType, ACMEAccountNewDrawerProps>();
};

export default ACMEAccountNewDrawer;
