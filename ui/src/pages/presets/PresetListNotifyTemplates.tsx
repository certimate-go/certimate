import { useState } from "react";
import { useTranslation } from "react-i18next";
import { IconDots, IconEdit, IconPlus, IconTrash } from "@tabler/icons-react";
import { useControllableValue, useMount } from "ahooks";
import { App, Button, Card, Divider, Dropdown, Form, Input, Typography } from "antd";
import { createSchemaFieldRule } from "antd-zod";
import { nanoid } from "nanoid/non-secure";
import { ClientResponseError } from "pocketbase";
import { z } from "zod";

import DrawerForm from "@/components/DrawerForm";
import Tips from "@/components/Tips";
import { useAntdForm, useZustandShallowSelector } from "@/hooks";
import { useNotifyTemplatesStore } from "@/stores/settings";
import { unwrapErrMsg } from "@/utils/error";

const MAX_TEMPLATE_COUNT = 99;

type PresetTemplate = {
  name: string;
  subject: string;
  message: string;
};

const PresetListNotifyTemplates = () => {
  const { t } = useTranslation();

  const { message, modal, notification } = App.useApp();

  const { templates, loading, loadedAtOnce, fetchTemplates, setTemplates, addTemplate, removeTemplateByIndex } = useNotifyTemplatesStore();
  useMount(() => {
    fetchTemplates().catch((err) => {
      if (err instanceof ClientResponseError && err.isAbort) {
        return;
      }

      console.error(err);
      notification.error({ title: t("common.text.request_error"), description: unwrapErrMsg(err) });
    });
  });

  const [creationDrawerOpen, setCreationDrawerOpen] = useState(false);
  const [detailDrawerOpen, setDetailDrawerOpen] = useState(false);
  const [detailDrawerRecord, setDetailDrawerRecord] = useState<PresetTemplate>();
  const [detailDrawerIndex, setDetailDrawerIndex] = useState<number>();

  const handleRecordCreateClick = () => {
    if (!loadedAtOnce) return;

    if (templates.length >= MAX_TEMPLATE_COUNT) {
      message.warning(t("preset.text.excceeded_warning"));
      return;
    }

    setCreationDrawerOpen(true);
  };

  const handleRecordDetailClick = (template: PresetTemplate, index: number) => {
    setDetailDrawerIndex(index);
    setDetailDrawerRecord({ ...template });
    setDetailDrawerOpen(true);
  };

  const handleRecordDeleteClick = (template: PresetTemplate, index: number) => {
    modal.confirm({
      title: <span className="text-error">{t("preset.actions.delete.modal.title", { name: template.name })}</span>,
      content: <span dangerouslySetInnerHTML={{ __html: t("preset.actions.delete.modal.content") }} />,
      icon: (
        <span className="anticon" role="img">
          <IconTrash className="text-error" size="1em" />
        </span>
      ),
      okText: t("common.button.confirm"),
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          await removeTemplateByIndex(index);
        } catch (err) {
          console.error(err);
          notification.error({ title: t("common.text.request_error"), description: unwrapErrMsg(err) });
        }
      },
    });
  };

  const handleCreationDrawerSubmit = async (values: PresetTemplate) => {
    try {
      await addTemplate(values);

      setCreationDrawerOpen(false);
    } catch (err) {
      console.error(err);
      notification.error({ title: t("common.text.request_error"), description: unwrapErrMsg(err) });
    }
  };

  const handleModificationDrawerSubmit = async (values: PresetTemplate) => {
    try {
      const newTemplates = [...templates];
      newTemplates[detailDrawerIndex!] = values;
      await setTemplates(newTemplates);

      setDetailDrawerIndex(void 0);
      setDetailDrawerRecord(void 0);
      setDetailDrawerOpen(false);
    } catch (err) {
      console.error(err);
      notification.error({ title: t("common.text.request_error"), description: unwrapErrMsg(err) });
    }
  };

  return (
    <>
      <Tips className="my-4" message={<span dangerouslySetInnerHTML={{ __html: t("preset.props.usage.notification.tips") }}></span>} />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
        <div className="h-40">
          <Card
            className="size-full text-gray-500 transition-all select-none hover:text-stone-800 dark:hover:text-stone-200"
            classNames={{ body: "!h-full" }}
            hoverable
            onClick={handleRecordCreateClick}
          >
            <div className="flex size-full flex-col items-center justify-center gap-4 py-4">
              <IconPlus size={36} stroke="1" />
              <div>{t("preset.actions.create.button")}</div>
            </div>
          </Card>
        </div>

        {templates.map((template, index) => (
          <div key={index} className="h-40">
            <Card
              key={template.name}
              className="size-full"
              styles={{
                body: { height: "100%", padding: "1rem" },
                header: { padding: "0.5rem 1rem" },
              }}
              extra={
                <Dropdown
                  menu={{
                    items: [
                      {
                        key: "edit",
                        label: t("preset.actions.modify.menu"),
                        icon: (
                          <span className="anticon scale-125">
                            <IconEdit size="1em" />
                          </span>
                        ),
                        onClick: (e) => {
                          e.domEvent.stopPropagation();
                          handleRecordDetailClick(template, index);
                        },
                      },
                      {
                        type: "divider",
                      },
                      {
                        key: "delete",
                        label: t("preset.actions.delete.menu"),
                        danger: true,
                        icon: (
                          <span className="anticon scale-125">
                            <IconTrash size="1em" />
                          </span>
                        ),
                        onClick: (e) => {
                          e.domEvent.stopPropagation();
                          handleRecordDeleteClick(template, index);
                        },
                      },
                    ],
                  }}
                  trigger={["click"]}
                >
                  <Button
                    icon={<IconDots size="1.25em" />}
                    type="text"
                    onClick={(e) => {
                      e.stopPropagation();
                    }}
                  />
                </Dropdown>
              }
              hoverable
              title={<Typography.Text ellipsis>{template.name}</Typography.Text>}
              onClick={() => {
                handleRecordDetailClick(template, index);
              }}
            >
              <Typography.Text ellipsis type="secondary">
                {template.subject}
              </Typography.Text>
              <Typography.Paragraph ellipsis={{ rows: 2 }} type="secondary">
                {template.message}
              </Typography.Paragraph>
            </Card>
          </div>
        ))}

        {loading && !loadedAtOnce && (
          <div className="h-40">
            <Card className="size-full" loading size="small" />
          </div>
        )}
      </div>

      <InternalEditDrawer
        data={{ name: "", subject: "", message: "" }}
        mode={"create"}
        open={creationDrawerOpen}
        afterClose={() => setCreationDrawerOpen(false)}
        onOpenChange={(open) => setCreationDrawerOpen(open)}
        onSubmit={handleCreationDrawerSubmit}
      />
      <InternalEditDrawer
        data={detailDrawerRecord}
        mode={"modify"}
        open={detailDrawerOpen}
        afterClose={() => setDetailDrawerOpen(false)}
        onOpenChange={(open) => setDetailDrawerOpen(open)}
        onSubmit={handleModificationDrawerSubmit}
      />
    </>
  );
};

const InternalEditDrawer = ({
  mode,
  data,
  onSubmit,
  ...props
}: {
  afterClose?: () => void;
  mode: "create" | "modify";
  data?: Nullish<PresetTemplate>;
  open: boolean;
  onOpenChange?: (open: boolean) => void;
  onSubmit?: (record: PresetTemplate) => void;
}) => {
  const { t } = useTranslation();

  const { templates } = useNotifyTemplatesStore(useZustandShallowSelector(["templates"]));

  const [open, setOpen] = useControllableValue<boolean>(props, {
    valuePropName: "open",
    defaultValuePropName: "defaultOpen",
    trigger: "onOpenChange",
  });

  const afterClose = () => {
    formInst.resetFields();
    props.afterClose?.();
  };

  const formSchema = z
    .object({
      name: z.string().nonempty(),
      subject: z.string().nonempty(),
      message: z.string().nonempty(),
    })
    .superRefine((values, ctx) => {
      if (values.name) {
        const name = values.name.trim();
        const count = templates.filter((t) => t.name.trim() === name).length;
        if (count > (mode === "create" ? 0 : 1)) {
          ctx.addIssue({
            code: "custom",
            message: t("preset.form.name.errmsg.duplicated"),
            path: ["name"],
          });
        }
      }
    });
  const formRule = createSchemaFieldRule(formSchema);
  const { form: formInst, formProps } = useAntdForm<z.infer<typeof formSchema>>({
    name: "viewPresetListNotifyTemplates_InternalDrawerForm_" + nanoid(),
    initialValues: data,
  });

  const handleFormFinish = async (values: z.infer<typeof formSchema>) => {
    switch (mode) {
      case "create":
      case "modify":
        {
          await onSubmit?.(values);
        }
        break;

      default:
        throw "Invalid props: `mode`";
    }

    setOpen(false);
  };

  return (
    <DrawerForm
      {...formProps}
      clearOnDestroy
      drawerProps={{
        afterOpenChange: (open) => !open && afterClose?.(),
        autoFocus: true,
        closable: { placement: "end" },
        destroyOnHidden: true,
        size: "large",
      }}
      form={formInst}
      layout="vertical"
      okText={mode === "create" ? t("common.button.submit") : mode === "modify" ? t("common.button.save") : void 0}
      open={open}
      preserve={false}
      title={mode === "create" ? t("preset.actions.create.modal.title") : mode === "modify" ? t("preset.actions.modify.modal.title") : void 0}
      validateTrigger="onSubmit"
      onFinish={handleFormFinish}
      onOpenChange={props.onOpenChange}
    >
      <Form.Item name="name" label={t("preset.form.name.label")} rules={[formRule]}>
        <Input maxLength={100} placeholder={t("preset.form.name.placeholder")} />
      </Form.Item>

      <Form.Item name="subject" label={t("preset.form.notification_subject.label")} rules={[formRule]}>
        <Input placeholder={t("preset.form.notification_subject.placeholder")} />
      </Form.Item>

      <Form.Item name="message" label={t("preset.form.notification_message.label")} rules={[formRule]}>
        <Input.TextArea
          classNames={{
            textarea: "scrollbar-thin",
          }}
          autoSize={{ minRows: 10 }}
          placeholder={t("preset.form.notification_message.placeholder")}
        />
      </Form.Item>

      <Divider />

      <Form.Item>
        <Tips message={<span dangerouslySetInnerHTML={{ __html: t("workflow_node.notify.form.template.guide") }}></span>} />
      </Form.Item>
    </DrawerForm>
  );
};

export default PresetListNotifyTemplates;
