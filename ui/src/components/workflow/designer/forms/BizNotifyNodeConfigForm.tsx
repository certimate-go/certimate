import { useContext, useEffect } from "react";
import { getI18n, useTranslation } from "react-i18next";
import { type FlowNodeEntity } from "@flowgram.ai/fixed-layout-editor";
import { IconChevronDown, IconPlus } from "@tabler/icons-react";
import { type AnchorProps, Button, Divider, Form, type FormInstance, Input, Switch } from "antd";
import { createSchemaFieldRule } from "antd-zod";
import { z } from "zod";

import AccessNewDrawer from "@/components/access/AccessNewDrawer";
import AccessSelect from "@/components/access/AccessSelect";
import HTMLFragment from "@/components/HTMLFragment";
import PresetNotifyTemplatesPopselect from "@/components/preset/PresetNotifyTemplatesPopselect";
import NotificationProviderPicker from "@/components/provider/NotificationProviderPicker";
import NotificationProviderSelect from "@/components/provider/NotificationProviderSelect";
import { schemaReadyRule, useProviderSchema } from "@/components/provider/schema/useProviderSchema";
import Show from "@/components/Show";
import Tips from "@/components/Tips";
import { type AccessModel } from "@/domain/access";
import { notificationProvidersMap } from "@/domain/provider";
import { type WorkflowNodeConfigForBizNotify, defaultNodeConfigForBizNotify } from "@/domain/workflow";
import { useAntdForm, useZustandShallowSelector } from "@/hooks";
import { useAccessesStore } from "@/stores/access";
import { usePluginCatalogStore } from "@/stores/pluginCatalog";

import { FormNestedFieldsContextProvider, NodeFormContextProvider, TemplateContext } from "./_context";
import SchemaConfigFields from "./SchemaConfigFields";
import TemplateFormItem from "./TemplateFormItem";
import { NodeType } from "../nodes/typings";

export interface BizNotifyNodeConfigFormProps {
  form: FormInstance;
  node: FlowNodeEntity;
}

const BizNotifyNodeConfigForm = ({ node, ...props }: BizNotifyNodeConfigFormProps) => {
  if (node.flowNodeType !== NodeType.BizNotify) {
    console.warn(`[certimate] current workflow node type is not: ${NodeType.BizNotify}`);
  }

  const { i18n, t } = useTranslation();

  const { accesses } = useAccessesStore(useZustandShallowSelector("accesses"));
  const accessOptionFilter = (_: string, option: AccessModel) => {
    if (option.reserve !== "notif") return false;
    return option.provider === notificationProvidersMap.get(fieldProvider)?.provider;
  };

  const initialValues = node.form?.getValueIn("config") as WorkflowNodeConfigForBizNotify | undefined;

  const formSchema = getSchema({ i18n });
  const formRule = createSchemaFieldRule(formSchema);
  const { form: formInst, formProps } = useAntdForm<z.infer<typeof formSchema>>({
    form: props.form,
    name: "workflowNodeBizNotifyNodeConfigForm",
    initialValues: initialValues ?? getInitialValues(),
  });

  const template = useContext(TemplateContext);
  const fieldProvider = Form.useWatch<string>("provider", { form: formInst, preserve: true });
  const schemaProvider = fieldProvider;
  const providerSchema = useProviderSchema(schemaProvider, "notify");
  const fieldProviderAccessId = Form.useWatch<string>("providerAccessId", { form: formInst, preserve: true });
  usePluginCatalogStore((state) => state.version);

  useEffect(() => {
    // 如果未选择通知渠道，则清空授权信息
    if (!fieldProvider && fieldProviderAccessId) {
      formInst.setFieldValue("providerAccessId", void 0);
      return;
    }

    // 如果已选择通知渠道只有一个授权信息，则自动选择该授权信息
    if (fieldProvider && !fieldProviderAccessId) {
      const availableAccesses = accesses
        .filter((access) => accessOptionFilter(access.provider, access))
        .filter((access) => notificationProvidersMap.get(fieldProvider)?.provider === access.provider);
      if (availableAccesses.length === 1) {
        formInst.setFieldValue("providerAccessId", availableAccesses[0].id);
      }
    }
  }, [accesses, fieldProvider, fieldProviderAccessId]);

  const handleProviderPick = (value: string) => {
    // 首次选择提供商时重置表单，避免来自导入的配置字段残留
    formInst.setFieldValue("provider", value);
    formInst.setFieldValue("providerAccessId", void 0);
    formInst.setFieldValue("providerConfig", void 0);
  };

  const handleProviderSelect = (value?: string | undefined) => {
    // 切换通知渠道时重置表单，避免其他通知渠道的配置字段残留
    if (initialValues?.provider === value) {
      formInst.setFieldValue("providerAccessId", void 0);
      formInst.resetFields(["providerConfig"]);
    } else {
      formInst.setFieldValue("providerAccessId", void 0);
      formInst.setFieldValue("providerConfig", void 0);
    }
  };

  return (
    <NodeFormContextProvider value={{ node }}>
      <Form {...formProps} clearOnDestroy={true} form={formInst} layout="vertical" preserve={false} scrollToFirstError>
        <Show when={!template && !fieldProvider}>
          <NotificationProviderPicker
            placeholder={t("workflow_node.notify.form.provider.search.placeholder")}
            showAvailability
            showSearch
            onSelect={handleProviderPick}
          />
        </Show>

        <div style={{ display: template || fieldProvider ? "block" : "none" }}>
          <div id="parameters" data-anchor="parameters">
            <TemplateFormItem name="subject" label={t("workflow_node.notify.form.subject.label")} rules={[formRule]}>
              <Input placeholder={t("workflow_node.notify.form.subject.placeholder")} />
            </TemplateFormItem>

            <TemplateFormItem parameterField="message" label={t("workflow_node.notify.form.message.label")}>
              <div className="absolute -top-1.5 right-0 -translate-y-full">
                <PresetNotifyTemplatesPopselect
                  trigger={["click"]}
                  onSelect={(_, template) => {
                    if (template) {
                      formInst.setFieldValue("subject", template.subject);
                      formInst.setFieldValue("message", template.message);
                    }
                  }}
                >
                  <Button size="small" type="link">
                    {t("preset.dropdown.notification.button")}
                    <IconChevronDown size="1.25em" />
                  </Button>
                </PresetNotifyTemplatesPopselect>
              </div>
              <Form.Item name="message" noStyle rules={[formRule]}>
                <Input.TextArea
                  classNames={{
                    textarea: "scrollbar-thin",
                  }}
                  autoSize={{ minRows: 3, maxRows: 10 }}
                  placeholder={t("workflow_node.notify.form.message.placeholder")}
                />
              </Form.Item>
            </TemplateFormItem>

            <Form.Item>
              <Tips>
                <HTMLFragment>{t("workflow_node.notify.form.template.guide")}</HTMLFragment>
              </Tips>
            </Form.Item>
          </div>

          <div id="channel" data-anchor="channel">
            <Divider size="small">
              <span className="text-xs font-normal text-foreground-muted">{t("workflow_node.notify.form_anchor.channel.title")}</span>
            </Divider>

            <TemplateFormItem
              name="provider"
              label={t("workflow_node.notify.form.provider.label")}
              rules={[formRule, schemaReadyRule(schemaProvider, providerSchema, t)]}
            >
              <NotificationProviderSelect
                allowClear
                disabled={!template && !!initialValues?.provider}
                placeholder={t("workflow_node.notify.form.provider.placeholder")}
                showAvailability
                showSearch
                onSelect={handleProviderSelect}
                onClear={handleProviderSelect}
              />
            </TemplateFormItem>

            <TemplateFormItem parameterField="providerAccessId" label={t("workflow_node.notify.form.provider_access.label")}>
              <div className="absolute -top-1.5 right-0 -translate-y-full">
                {fieldProvider && (
                  <AccessNewDrawer
                    afterDataCreated={(data) => {
                      if (!accessOptionFilter(data.provider, data)) return;
                      formInst.setFieldValue("providerAccessId", data.id);
                    }}
                    data={{ provider: fieldProvider }}
                    popupTrigger={
                      <Button size="small" type="link">
                        {t("workflow_node.notify.form.provider_access.button")}
                        <IconPlus size="1.25em" />
                      </Button>
                    }
                    usage="notification"
                  />
                )}
              </div>
              <Form.Item name="providerAccessId" dependencies={["provider"]} noStyle rules={[formRule]}>
                <AccessSelect
                  disabled={!fieldProvider}
                  placeholder={t("workflow_node.notify.form.provider_access.placeholder")}
                  showSearch
                  onFilter={accessOptionFilter}
                />
              </Form.Item>
            </TemplateFormItem>

            <FormNestedFieldsContextProvider value={{ parentNamePath: "providerConfig" }}>
              {schemaProvider && <SchemaConfigFields key={schemaProvider} envelope={providerSchema} />}
            </FormNestedFieldsContextProvider>
          </div>

          <div id="strategy" data-anchor="strategy">
            <Divider size="small">
              <span className="text-xs font-normal text-foreground-muted">{t("workflow_node.notify.form_anchor.strategy.title")}</span>
            </Divider>

            <TemplateFormItem parameterField="skipOnAllPrevSkipped" label={t("workflow_node.notify.form.skip_on_all_prev_skipped.label")}>
              <span className="me-2 inline-block">{t("workflow_node.notify.form.skip_on_all_prev_skipped.prefix")}</span>
              <span className="inline-block">
                <Form.Item name="skipOnAllPrevSkipped" noStyle rules={[formRule]}>
                  <Switch
                    checkedChildren={t("workflow_node.notify.form.skip_on_all_prev_skipped.switch.on")}
                    unCheckedChildren={t("workflow_node.notify.form.skip_on_all_prev_skipped.switch.off")}
                  />
                </Form.Item>
              </span>
              <span className="ms-2 inline-block">{t("workflow_node.notify.form.skip_on_all_prev_skipped.suffix")}</span>
            </TemplateFormItem>
          </div>
        </div>
      </Form>
    </NodeFormContextProvider>
  );
};

const getAnchorItems = ({ i18n = getI18n() }: { i18n?: ReturnType<typeof getI18n> }): Required<AnchorProps>["items"] => {
  const { t } = i18n;

  return ["parameters", "channel", "strategy"].map((key) => ({
    key: key,
    title: t(`workflow_node.notify.form_anchor.${key}.tab`),
    href: "#" + key,
  }));
};

const getInitialValues = (): Nullish<z.infer<ReturnType<typeof getSchema>>> => {
  return {
    subject: "",
    message: "",
    ...(defaultNodeConfigForBizNotify() as Nullish<z.infer<ReturnType<typeof getSchema>>>),
  };
};

const getSchema = ({ i18n = getI18n() }: { i18n?: ReturnType<typeof getI18n> }) => {
  const { t: _ } = i18n;

  return z.object({
    subject: z.string().nonempty(),
    message: z.string().nonempty(),
    provider: z.string().nonempty(),
    providerAccessId: z.string().nonempty(),
    providerConfig: z.any().nullish(),
    skipOnAllPrevSkipped: z.boolean().nullish(),
  });
};

const _default = Object.assign(BizNotifyNodeConfigForm, {
  getAnchorItems,
  getSchema,
});

export default _default;
