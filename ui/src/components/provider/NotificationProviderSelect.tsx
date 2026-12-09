import { useTranslation } from "react-i18next";
import { Avatar, Select, theme } from "antd";

import { type NotificationProvider, notificationProvidersMap } from "@/domain/provider";
import { useCatalogProviders } from "@/stores/pluginCatalog";
import { mergeCls } from "@/utils/css";
import { matchSearchOption } from "@/utils/search";

import { type SharedSelectProps, useSelectDataSource } from "./_shared";

export interface NotificationProviderSelectProps extends SharedSelectProps<NotificationProvider> {
  showAvailability?: boolean;
}

const NotificationProviderSelect = ({ showAvailability = false, onFilter, ...props }: NotificationProviderSelectProps) => {
  const { t } = useTranslation();

  const { token: themeToken } = theme.useToken();

  const providers = useCatalogProviders(notificationProvidersMap);

  const dataSource = useSelectDataSource({
    dataSource: providers,
    filters: [onFilter!],
  });

  const options = (() => {
    const convert = (providers: NotificationProvider[]): Array<{ key: string; value: string; label: string; data: NotificationProvider }> => {
      return providers.map((provider) => ({
        key: provider.type,
        value: provider.type,
        label: t(provider.name),
        data: provider,
      }));
    };

    return showAvailability
      ? [
          {
            label: t("provider.text.available_group"),
            options: convert(dataSource.available),
          },
          {
            label: t("provider.text.unavailable_group"),
            options: convert(dataSource.unavailable),
          },
        ].filter((group) => group.options.length > 0)
      : convert(dataSource.filtered);
  })();

  const renderOption = (key: string) => {
    const provider = providers.find((provider) => provider.type === key);
    return (
      <div className="flex items-center gap-2 overflow-hidden">
        <Avatar shape="square" src={provider?.icon} size="small" />
        <span className={mergeCls("flex-1 truncated", { ["text-foreground-muted"]: provider?.builtin })}>{t(provider?.name ?? key)}</span>
        {!provider && <span className="text-foreground-muted">{t("plugin.market.status.not_installed")}</span>}
      </div>
    );
  };

  return (
    <Select
      {...props}
      labelRender={({ value }) => {
        if (typeof value === "string") {
          return renderOption(value);
        }

        return <span style={{ color: themeToken.colorTextPlaceholder }}>{props.placeholder}</span>;
      }}
      options={options}
      optionLabelProp={void 0}
      optionRender={({ data: { value } }) => (typeof value === "string" ? renderOption(value) : null)}
      showSearch={{
        filterOption: (inputValue, option) => matchSearchOption(inputValue, option!),
      }}
    />
  );
};

export default NotificationProviderSelect;
