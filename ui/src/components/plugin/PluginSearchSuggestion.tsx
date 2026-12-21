import { useTranslation } from "react-i18next";
import { Typography } from "antd";

import { type MarketEntry } from "@/api/pluginmarket";
import OfficialBadge from "./OfficialBadge";

const PluginSearchSuggestion = ({ entry }: { entry: MarketEntry }) => {
  const { t, i18n } = useTranslation();
  const name =
    entry.display_name ||
    (entry.display_name_key && i18n.exists(entry.display_name_key) ? t(entry.display_name_key, entry.provider_type) : entry.provider_type);
  return (
    <div className="min-w-0">
      <div className="flex items-center gap-1">
        <span className="min-w-0 truncate">{name}</span>
        {entry.official && <OfficialBadge />}
      </div>
      <Typography.Text type="secondary" className="block truncate text-xs">
        {entry.provider_type} · {entry.source.repository || t("plugin.market.sources.local")}
      </Typography.Text>
    </div>
  );
};

export default PluginSearchSuggestion;
