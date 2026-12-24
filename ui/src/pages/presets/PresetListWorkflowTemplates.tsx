import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { IconDots, IconEdit, IconPlayerPlay, IconSearch, IconTrash } from "@tabler/icons-react";
import { useMount } from "ahooks";
import { App, Button, Card, Dropdown, Empty, Input, Spin, Tag } from "antd";
import { ClientResponseError } from "pocketbase";

import { getWorkflowTemplate, listWorkflowTemplates, removeWorkflowTemplate } from "@/api/collections/workflowTemplate";
import HTMLFragment from "@/components/HTMLFragment";
import Show from "@/components/Show";
import Tips from "@/components/Tips";
import WorkflowTemplateApplyDrawer from "@/components/workflow/WorkflowTemplateApplyDrawer";
import WorkflowTemplateEditor from "@/components/workflow/WorkflowTemplateEditor";
import { type WorkflowTemplateModel } from "@/domain/workflowTemplate";
import { useZustandShallowSelector } from "@/hooks";
import { usePluginCatalogStore } from "@/stores/pluginCatalog";
import { unwrapErrMsg } from "@/utils/error";
import { matchSearchOption } from "@/utils/search";

const PresetListWorkflowTemplates = () => {
  const { t } = useTranslation();

  const navigate = useNavigate();

  const { modal, notification } = App.useApp();

  const { loaded: pluginCatalogLoaded, init: pluginCatalogInit } = usePluginCatalogStore(useZustandShallowSelector(["loaded", "init"]));
  useMount(() => {
    if (!pluginCatalogLoaded) {
      pluginCatalogInit();
    }
  });

  const [templates, setTemplates] = useState<WorkflowTemplateModel[]>();
  const [keyword, setKeyword] = useState("");

  const filteredTemplates = useMemo(() => {
    if (!keyword) return templates ?? [];
    return (templates ?? []).filter((template) => matchSearchOption(keyword, { label: template.name }));
  }, [templates, keyword]);

  const reload = async () => {
    const res = await listWorkflowTemplates();
    setTemplates(res);
    return res;
  };

  useMount(() => {
    reload().catch((err) => {
      if (err instanceof ClientResponseError && err.isAbort) {
        return;
      }

      console.error(err);
      setTemplates([]);
    });
  });

  const [applyDrawerTemplate, setApplyDrawerTemplate] = useState<WorkflowTemplateModel>();
  const [editing, setEditing] = useState<WorkflowTemplateModel | "new">();
  const [previewTemplate, setPreviewTemplate] = useState<WorkflowTemplateModel>();

  const handleDeleteClick = (template: WorkflowTemplateModel) => {
    modal.confirm({
      title: <span className="text-error">{t("preset.actions.delete.modal.title", { name: template.name })}</span>,
      content: <HTMLFragment>{t("preset.actions.delete.modal.content")}</HTMLFragment>,
      icon: (
        <span className="anticon" role="img">
          <IconTrash color="var(--color-error)" size="1em" />
        </span>
      ),
      okText: t("common.button.confirm"),
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          await removeWorkflowTemplate(template.id);
          await reload();
        } catch (err) {
          console.error(err);
          notification.error({ title: t("common.text.request_error"), description: unwrapErrMsg(err) });
        }
      },
    });
  };

  const handleUseClick = (template: WorkflowTemplateModel) => {
    getWorkflowTemplate(template.id)
      .then((detail) => setApplyDrawerTemplate(detail))
      .catch((err) => {
        console.error(err);
        notification.error({ title: t("common.text.request_error"), description: unwrapErrMsg(err) });
      });
  };

  return (
    <>
      <Tips className="mb-4">
        <HTMLFragment>{t("preset.props.usage.workflow.tips")}</HTMLFragment>
      </Tips>

      <div className="mb-4 flex items-center gap-4">
        <Input
          className="flex-1"
          allowClear
          suffix={<IconSearch size="1.25em" />}
          placeholder={t("preset.workflow.search.placeholder")}
          onChange={(e) => setKeyword(e.target.value.trim())}
        />
        <Button type="primary" onClick={() => setEditing("new")}>
          {t("workflow.template.editor.new")}
        </Button>
      </div>

      <Show
        when={(filteredTemplates?.length ?? 0) > 0}
        fallback={
          <Show
            when={templates == null}
            fallback={
              <div className="py-12">
                <Empty description={t("preset.workflow.empty")} />
              </div>
            }
          >
            <div className="flex h-40 items-center justify-center">
              <Spin />
            </div>
          </Show>
        }
      >
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-3">
          {filteredTemplates!.map((template) => {
            return (
              <Card key={template.id} className="group/card size-full" hoverable onClick={() => handleUseClick(template)}>
                <div className="flex items-start justify-between gap-2 overflow-hidden">
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium transition-colors group-hover/card:text-primary">{template.name}</div>
                    <p className="my-1 min-h-8 text-foreground-muted">{template.description}</p>
                    <div className="flex items-center gap-1.5 text-xs text-gray-500">
                      <Tag>{t("workflow.template.editor.count", { count: template.params.length })}</Tag>
                    </div>
                  </div>
                  <div
                    className="shrink-0"
                    onClick={(e) => {
                      e.stopPropagation();
                    }}
                  >
                    <Dropdown
                      menu={{
                        items: [
                          {
                            key: "use",
                            label: t("preset.workflow.menu.use"),
                            icon: <IconPlayerPlay size="1.25em" />,
                            onClick: () => handleUseClick(template),
                          },
                          {
                            key: "edit",
                            label: t("preset.workflow.menu.edit"),
                            icon: <IconEdit size="1.25em" />,
                            onClick: () => setEditing(template),
                          },
                          {
                            key: "preview",
                            label: t("preset.workflow.menu.preview"),
                            onClick: () => setPreviewTemplate(template),
                          },
                          { type: "divider" },
                          {
                            key: "delete",
                            label: <span className="text-error">{t("preset.workflow.menu.delete")}</span>,
                            icon: <IconTrash color="var(--color-error)" size="1.25em" />,
                            danger: true,
                            onClick: () => handleDeleteClick(template),
                          },
                        ],
                      }}
                      trigger={["click"]}
                    >
                      <Button icon={<IconDots size="1.25em" />} type="text" />
                    </Dropdown>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      </Show>

      {applyDrawerTemplate && (
        <WorkflowTemplateApplyDrawer
          template={applyDrawerTemplate}
          original={applyDrawerTemplate}
          onInstantiated={(id) => navigate(`/workflows/${id}`)}
          onClose={() => setApplyDrawerTemplate(undefined)}
        />
      )}
      {previewTemplate && <WorkflowTemplateApplyDrawer template={previewTemplate} onClose={() => setPreviewTemplate(undefined)} />}
      {editing && (
        <WorkflowTemplateEditor original={editing === "new" ? undefined : editing} onClose={() => setEditing(undefined)} onSaved={() => void reload()} />
      )}
    </>
  );
};

export default PresetListWorkflowTemplates;
