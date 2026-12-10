import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router-dom";
import { Segmented } from "antd";

import PageHeader from "@/components/PageHeader";
import Show from "@/components/Show";

import PresetListNotifyTemplates from "./PresetListNotifyTemplates";
import PresetListScriptTemplates from "./PresetListScriptTemplates";
import PresetListWorkflowTemplates from "./PresetListWorkflowTemplates";

type PresetUsages = "notification" | "script" | "workflow";

const PresetList = () => {
  const [searchParams, setSearchParams] = useSearchParams();

  const { t } = useTranslation();

  const [tabValue, setTabValue] = useState<PresetUsages>(() => {
    return (searchParams.get("usage") || "notification") as PresetUsages;
  });

  const handleTabChange = (key: string) => {
    setTabValue(key as PresetUsages);
    setSearchParams((prev) => {
      prev.set("usage", key);
      return prev;
    });
  };

  return (
    <div className="px-6 py-4">
      <div className="container">
        <PageHeader title={t("preset.page.heading")} description={t("preset.page.subheading")} />
      </div>

      <div className="container">
        <Segmented
          className="w-full shadow-sm sm:w-auto"
          classNames={{
            item: "sm:px-2 w-full sm:w-auto",
            label: "text-sm! leading-[36px]",
          }}
          options={[
            { value: "notification", label: t("preset.props.usage.notification") },
            { value: "script", label: t("preset.props.usage.script") },
            // TODO: 暂时隐藏工作流模板入口
            // { value: "workflow", label: t("preset.props.usage.workflow") },
          ]}
          size="large"
          value={tabValue}
          onChange={handleTabChange}
        />

        <div className="relative mt-4">
          <Show>
            <Show.Case when={tabValue === "notification"}>
              <PresetListNotifyTemplates />
            </Show.Case>
            <Show.Case when={tabValue === "script"}>
              <PresetListScriptTemplates />
            </Show.Case>
            <Show.Case when={tabValue === "workflow"}>
              <PresetListWorkflowTemplates />
            </Show.Case>
          </Show>
        </div>
      </div>
    </div>
  );
};

export default PresetList;
