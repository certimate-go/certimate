import { useState } from "react";
import { useTranslation } from "react-i18next";
import { IconDots, IconEdit, IconPlus, IconTrash } from "@tabler/icons-react";
import { useMount } from "ahooks";
import { App, Button, Card, Divider, Dropdown, Form, Input } from "antd";
import { createSchemaFieldRule } from "antd-zod";
import { nanoid } from "nanoid/non-secure";
import { ClientResponseError } from "pocketbase";
import { z } from "zod";

import DrawerForm from "@/components/DrawerForm";
import Tips from "@/components/Tips";
import { useAntdForm } from "@/hooks";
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

  const { templates, loading, loadedAtOnce, ...templatesState } = useNotifyTemplatesStore();
  useMount(() => {
    templatesState.fetchTemplates().catch((err) => {
      if (err instanceof ClientResponseError && err.isAbort) {
        return;
      }

      console.error(err);
      notification.error({ title: t("common.text.request_error"), description: unwrapErrMsg(err) });
    });
  });

  const [newDrawerOpen, setNewDrawerOpen] = useState(false);
  const [editDrawerOpen, setEditDrawerOpen] = useState(false);
  const [editDrawerRecord, setEditDrawerRecord] = useState<PresetTemplate>();
  const [editDrawerIndex, setEditDrawerIndex] = useState<number>();

  const handleRecordCreateClick = () => {
    if (!loadedAtOnce) return;

    if (templates.length >= MAX_TEMPLATE_COUNT) {
      message.warning(t("preset.text.excceeded_warning"));
      return;
    }

    setNewDrawerOpen(true);
  };

  const handleRecordDetailClick = (template: PresetTemplate, index: number) => {
    setEditDrawerIndex(index);
    setEditDrawerRecord({ ...template });
    setEditDrawerOpen(true);
  };

  const handleRecordDeleteClick = (template: PresetTemplate, index: number) => {
    modal.confirm({
      title: <div className="text-error">{t("preset.actions.delete.modal.title", { name: template.name })}</div>,
      content: <div dangerouslySetInnerHTML={{ __html: t("preset.actions.delete.modal.content") }} />,
      icon: (
        <span className="anticon" role="img">
          <IconTrash color="var(--color-error)" size="1em" />
        </span>
      ),
      okText: t("common.button.confirm"),
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          await templatesState.removeTemplateByIndex(index);
        } catch (err) {
          console.error(err);
          notification.error({ title: t("common.text.request_error"), description: unwrapErrMsg(err) });
        }
      },
    });
  };

  const handleNewDrawerSubmit = async (values: PresetTemplate) => {
    try {
      await templatesState.addTemplate(values);

      setNewDrawerOpen(false);
    } catch (err) {
      console.error(err);
      notification.error({ title: t("common.text.request_error"), description: unwrapErrMsg(err) });
    }
  };

  const handleEditDrawerSubmit = async (values: PresetTemplate) => {
    try {
      const newTemplates = [...templates];
      newTemplates[editDrawerIndex!] = values;
      await templatesState.setTemplates(newTemplates);

      setEditDrawerIndex(void 0);
      setEditDrawerRecord(void 0);
      setEditDrawerOpen(false);
    } catch (err) {
      console.error(err);
      notification.error({ title: t("common.text.request_error"), description: unwrapErrMsg(err) });
    }
  };

  return (
    <>
      <Tips className="my-4">
        <span dangerouslySetInnerHTML={{ __html: t("preset.props.usage.notification.tips") }}></span>
      </Tips>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
        <div className="h-40">
          <Card className="group/card size-full transition-all select-none" classNames={{ body: "h-full!" }} hoverable onClick={handleRecordCreateClick}>
            <div className="flex size-full flex-col items-center justify-center gap-4 py-4">
              <IconPlus size={36} stroke="1" />
              <div className="text-foreground-muted group-hover/card:text-foreground">{t("preset.actions.create.button")}</div>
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
                        label: t("preset.actions.edit.menu"),
                        icon: <IconEdit size="1.25em" />,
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
                        icon: <IconTrash size="1.25em" />,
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
                    className="text-foreground-muted hover:text-foreground"
                    icon={<IconDots size="1.25em" />}
                    type="text"
                    onClick={(e) => {
                      e.stopPropagation();
                    }}
                  />
                </Dropdown>
              }
              hoverable
              title={<div className="truncate">{template.name}</div>}
              onClick={() => {
                handleRecordDetailClick(template, index);
              }}
            >
              <div className="truncate text-foreground-muted">{template.subject}</div>
              <div className="line-clamp-2 text-foreground-muted">{template.message}</div>
            </Card>
          </div>
        ))}

        {loading && !loadedAtOnce && (
          <div className="h-40">
            <Card className="size-full" loading size="small" />
          </div>
        )}
      </div>

      <PresetListNotifyTemplateDrawer
        data={{ name: "", subject: "", message: "" }}
        fresh={true}
        open={newDrawerOpen}
        onOpenChange={(open) => setNewDrawerOpen(open)}
        onSubmit={handleNewDrawerSubmit}
      />
      <PresetListNotifyTemplateDrawer
        data={editDrawerRecord}
        fresh={false}
        open={editDrawerOpen}
        onOpenChange={(open) => setEditDrawerOpen(open)}
        onSubmit={handleEditDrawerSubmit}
      />
    </>
  );
};

const PresetListNotifyTemplateDrawer = ({
  data,
  fresh,
  open,
  onOpenChange,
  onSubmit,
}: {
  data?: Nullish<PresetTemplate>;
  fresh: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (values: PresetTemplate) => void;
}) => {
  const { t } = useTranslation();

  const { templates } = useNotifyTemplatesStore();

  const afterClose = () => {
    formInst.resetFields();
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
        if (count > (fresh ? 0 : 1)) {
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
    await onSubmit?.(values);
    onOpenChange?.(false);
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
      okText={fresh ? t("common.button.submit") : t("common.button.save")}
      open={open}
      preserve={false}
      title={fresh ? t("preset.actions.create.modal.title") : t("preset.actions.edit.modal.title")}
      validateTrigger="onSubmit"
      onFinish={handleFormFinish}
      onOpenChange={onOpenChange}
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
        <Tips>
          <span dangerouslySetInnerHTML={{ __html: t("workflow_node.notify.form.template.guide") }}></span>
        </Tips>
      </Form.Item>
    </DrawerForm>
  );
};

export default PresetListNotifyTemplates;
