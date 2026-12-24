import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { IconBoxMultiple, IconCirclePlus, IconEdit, IconEraser, IconPlugConnected, IconPlus, IconReload, IconTrash } from "@tabler/icons-react";
import { useRequest } from "ahooks";
import { App, AutoComplete, Avatar, Button, Flex, Input, Pagination, Segmented, Select, Tag } from "antd";
import dayjs from "dayjs";
import { produce } from "immer";
import { ClientResponseError } from "pocketbase";

import { get as getAccess } from "@/api/collections/access";
import AccessEditDrawer, { type AccessEditDrawerProps } from "@/components/access/AccessEditDrawer";
import AccessNewDrawer from "@/components/access/AccessNewDrawer";
import ActionButton from "@/components/ActionButton";
import DataList, { type DataListRowSelection } from "@/components/DataList";
import Empty from "@/components/Empty";
import HTMLFragment from "@/components/HTMLFragment";
import PageHeader from "@/components/PageHeader";
import RecordSearchSuggestion from "@/components/RecordSearchSuggestion";
import Show from "@/components/Show";
import SortDropButton from "@/components/SortDropButton";
import { type AccessModel } from "@/domain/access";
import { ACCESS_USAGES, getAccessProvider } from "@/domain/provider";
import { useBrowserResponsive, useListSearch, useZustandShallowSelector } from "@/hooks";
import { useAccessesStore } from "@/stores/access";
import { usePluginCatalogStore } from "@/stores/pluginCatalog";
import { unwrapErrMsg } from "@/utils/error";

type AccessUsages = NonNullable<AccessEditDrawerProps["usage"]>;

const recordUsage = (reserve: AccessModel["reserve"]): AccessUsages => (reserve === "notif" ? "notification" : reserve === "ca" ? "ca" : "dns-hosting");

const matchesAccess = (access: AccessModel, keyword: string, usage: string) => {
  if (keyword && access.id !== keyword && !access.name.includes(keyword)) return false;
  if (usage === "ca") return access.reserve === "ca" && getAccessProvider(access.provider)?.usages.includes(ACCESS_USAGES.CA);
  return recordUsage(access.reserve) === usage;
};

const AccessList = () => {
  const navigate = useNavigate();

  const { t } = useTranslation();

  const { modal, notification } = App.useApp();

  const catalogVersion = usePluginCatalogStore((state) => state.version);

  const { accesses, fetchAccesses, deleteAccess } = useAccessesStore(useZustandShallowSelector(["accesses", "fetchAccesses", "deleteAccess"]));

  const responsive = useBrowserResponsive();
  const usageOptions = [
    { value: "dns-hosting", label: t("access.props.usage.dns_hosting") },
    { value: "ca", label: t("access.props.usage.ca") },
    { value: "notification", label: t("access.props.usage.notification") },
  ] satisfies { value: AccessUsages; label: string }[];
  const { searchProps, sorters, handleSorterChange, page, pageSize, handlePaginationChange } = useListSearch([
    { key: "usage", label: t("access.props.usage.label"), options: usageOptions },
  ]);
  const { keyword, filters } = searchProps.value;
  // 用途决定新建授权时可选的提供商，清空关键词时仍需保留。
  const usage = filters.usage ?? "dns-hosting";
  const [draft, setDraft] = useState<{ keyword: string; usage: string; value: string }>();
  if (draft && (draft.keyword !== keyword || draft.usage !== usage)) setDraft(undefined);

  const handleSearch = (value: string, nextUsage = usage) => {
    setDraft(undefined);
    searchProps.onSearch({ keyword: value.trim(), filters: { usage: nextUsage } });
  };
  const usageProps = {
    "aria-label": t("access.props.usage.label"),
    options: usageOptions,
    value: usage,
    onChange: (value: string) => handleSearch(keyword, value),
  };
  const suggestionKeyword = draft?.value.trim();
  const suggestions = suggestionKeyword
    ? accesses
        .filter((access) => matchesAccess(access, suggestionKeyword, usage))
        .slice(0, 10)
        .map(({ id, name }) => ({ value: id, label: <RecordSearchSuggestion name={name} id={id} /> }))
    : [];

  const [listData, setListData] = useState<AccessModel[]>([]);
  const [listTotal, setListTotal] = useState<number>(0);
  const [listSelectedRowKeys, setListSelectedRowKeys] = useState<string[]>([]);
  const listRowSelection: DataListRowSelection = {
    selectedRowKeys: listSelectedRowKeys,
    onChange: (selectedRowKeys) => {
      setListSelectedRowKeys(selectedRowKeys as string[]);
    },
  };

  const {
    loading,
    error: loadError,
    run: refreshData,
  } = useRequest(
    async () => {
      const list = await fetchAccesses();
      const startIdx = (page - 1) * pageSize;
      const endIdx = startIdx + pageSize;
      const items = list
        .filter((access) => matchesAccess(access, keyword, usage))
        .sort((a, b) => {
          if (!sorters.field) return 0;

          const aval = a[sorters.field as keyof AccessModel];
          const bval = b[sorters.field as keyof AccessModel];
          if (aval === bval) return 0;
          if (sorters.direction === "asc") return aval > bval ? 1 : -1;
          return aval < bval ? 1 : -1;
        });
      return Promise.resolve({
        items: items.slice(startIdx, endIdx),
        totalItems: items.length,
      });
    },
    {
      refreshDeps: [keyword, usage, sorters.field, sorters.direction, page, pageSize, catalogVersion],
      onSuccess: (res) => {
        setListData(res.items);
        setListTotal(res.totalItems);
        setListSelectedRowKeys([]);
      },
      onError: (err) => {
        if (err instanceof ClientResponseError && err.isAbort) {
          return;
        }

        setListData([]);
        setListTotal(0);
        setListSelectedRowKeys([]);
        console.error(err);
        notification.error({ title: t("common.text.request_error"), description: unwrapErrMsg(err) });
      },
    }
  );

  const handleReloadClick = () => {
    if (loading) return;

    refreshData();
  };

  const { drawerProps: newDrawerProps, ...newDrawer } = AccessNewDrawer.useDrawer();
  const { drawerProps: editDrawerProps, ...editDrawer } = AccessEditDrawer.useDrawer();

  const handleRecordCreateClick = () => {
    navigate(`/accesses/new?usage=${usage}`);
  };

  const handleRecordDuplicateClick = (access: AccessModel) => {
    const copier = (data: AccessModel) =>
      produce(data, (draft) => {
        draft.id = (void 0)!;
        draft.created = (void 0)!;
        draft.updated = (void 0)!;
        draft.name = `${draft.name}-copy`;
        return draft;
      });
    const drawer = newDrawer.open({ data: copier(access), loading: true });
    getAccess(access.id).then((data) => {
      drawer.safeUpdate({ data: copier(data), loading: false });
    });
  };

  const handleRecordDetailClick = (access: AccessModel) => {
    const drawer = editDrawer.open({ data: access, loading: true });
    getAccess(access.id).then((data) => {
      drawer.safeUpdate({ data, loading: false });
    });
  };

  const handleRecordDeleteClick = async (access: AccessModel) => {
    modal.confirm({
      title: <span className="text-error">{t("access.actions.delete.modal.title", { name: access.name })}</span>,
      content: <HTMLFragment>{t("access.actions.delete.modal.content")}</HTMLFragment>,
      icon: (
        <span className="anticon" role="img">
          <IconTrash color="var(--color-error)" size="1em" />
        </span>
      ),
      okText: t("common.button.confirm"),
      okButtonProps: { danger: true },
      onOk: async () => {
        // TODO: 有关联数据的不允许被删除
        try {
          const resp = await deleteAccess(access);
          if (resp) {
            setListData((prev) => prev.filter((item) => item.id !== access.id));
            setListTotal((prev) => prev - 1);
            setListSelectedRowKeys((prev) => prev.filter((key) => key !== access.id));
            refreshData();
          }
        } catch (err) {
          console.error(err);
          notification.error({ title: t("common.text.request_error"), description: unwrapErrMsg(err) });
        }
      },
    });
  };

  const handleBatchDeleteClick = () => {
    const selectedAccesses = listData.filter((item) => listSelectedRowKeys.includes(item.id));
    if (selectedAccesses.length === 0) {
      return;
    }

    modal.confirm({
      title: <span className="text-error">{t("access.actions.batch_delete.modal.title")}</span>,
      content: <HTMLFragment>{t("access.actions.batch_delete.modal.content", { count: selectedAccesses.length })}</HTMLFragment>,
      icon: (
        <span className="anticon" role="img">
          <IconTrash color="var(--color-error)" size="1em" />
        </span>
      ),
      okText: t("common.button.confirm"),
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          const resp = await deleteAccess(selectedAccesses);
          if (resp) {
            setListData((prev) => prev.filter((item) => !listSelectedRowKeys.includes(item.id)));
            setListTotal((prev) => prev - selectedAccesses.length);
            setListSelectedRowKeys([]);
            refreshData();
          }
        } catch (err) {
          console.error(err);
          notification.error({ title: t("common.text.request_error"), description: unwrapErrMsg(err) });
        }
      },
    });
  };

  return (
    <div className="px-6 py-4">
      <div className="container">
        <PageHeader
          title={t("access.page.heading")}
          description={t("access.page.subheading")}
          extra={{
            primary: (
              <>
                <Button className="flex-1 sm:flex-none" icon={<IconPlus size="1.25em" />} size="large" type="primary" onClick={handleRecordCreateClick}>
                  <span className="text-sm">{t("access.actions.create.button")}</span>
                </Button>
              </>
            ),
            secondary: (
              <>
                <Button aria-label={t("common.button.reload")} icon={<IconReload size="1.25em" />} loading={loading} size="large" onClick={handleReloadClick} />
              </>
            ),
          }}
        />
      </div>

      <div className="container">
        <AutoComplete
          className="w-full md:max-w-160"
          defaultActiveFirstOption={false}
          options={suggestions}
          showSearch={{ filterOption: false, onSearch: (value) => setDraft({ keyword, usage, value }) }}
          value={draft?.value ?? keyword}
          onSelect={(id) => handleSearch(id)}
        >
          <Input.Search
            allowClear
            aria-label={t("access.actions.search.input.placeholder")}
            classNames={{ input: "text-sm! placeholder:text-sm!" }}
            placeholder={t("access.actions.search.input.placeholder")}
            size="large"
            onSearch={(value, event) => {
              if (event && "key" in event && event.currentTarget instanceof HTMLInputElement) {
                const active = event.currentTarget.getAttribute("aria-activedescendant");
                if (active && document.getElementById(active)) return;
              }
              handleSearch(value);
            }}
          />
        </AutoComplete>

        <div className="mt-4">
          {responsive.md ? (
            <Segmented {...usageProps} className="shadow-sm" classNames={{ label: "text-sm! leading-[36px]" }} size="large" />
          ) : (
            <Select {...usageProps} className="w-full" size="large" />
          )}
        </div>

        <div className="relative mt-4">
          <DataList<AccessModel>
            styles={{ header: { paddingTop: "0.75rem", paddingBottom: "0.75rem" } }}
            items={listData}
            empty={
              <Empty
                className="py-24"
                title={loadError ? t("common.text.nodata_failed") : t(keyword ? "access.text.no_matches" : "access.text.nodata")}
                description={loadError ? unwrapErrMsg(loadError) : keyword ? undefined : t("access.text.nodata_description")}
                icon={<IconPlugConnected size={24} />}
                extra={
                  loadError ? (
                    <Button className="text-inherit" icon={<IconReload size="1.25em" />} onClick={handleReloadClick}>
                      {t("common.button.reload")}
                    </Button>
                  ) : (
                    <Flex align="center" justify="center" gap="small">
                      {keyword && (
                        <Button className="text-inherit" icon={<IconEraser size="1.25em" />} onClick={() => handleSearch("")}>
                          {t("common.button.reset_filters")}
                        </Button>
                      )}
                      <Button ghost icon={<IconCirclePlus size="1.25em" />} type="primary" onClick={handleRecordCreateClick}>
                        {t("access.actions.create.button")}
                      </Button>
                    </Flex>
                  )
                }
              />
            }
            header={{
              extra: (
                <Show>
                  <Show.Case when={listSelectedRowKeys.length > 0}>
                    <Button color="danger" icon={<IconTrash size="1.25em" />} iconPlacement="start" variant="text" onClick={handleBatchDeleteClick}>
                      {t("common.button.delete")}
                    </Button>
                  </Show.Case>
                  <Show.Default>
                    <SortDropButton
                      options={[
                        { value: "name", label: t("access.actions.search.sorter.name.label") },
                        { value: "created", label: t("access.actions.search.sorter.created_at.label") },
                        { value: "updated", label: t("access.actions.search.sorter.updated_at.label") },
                      ]}
                      type="text"
                      value={sorters.field}
                      direction={sorters.direction}
                      onChange={handleSorterChange}
                    />
                  </Show.Default>
                </Show>
              ),
            }}
            loading={loading}
            renderItem={(item, index) => (
              <AccessListItem
                item={item}
                index={index}
                onClick={() => handleRecordDetailClick(item)}
                onActionEditClick={() => handleRecordDetailClick(item)}
                onActionDuplicateClick={() => handleRecordDuplicateClick(item)}
                onActionDeleteClick={() => handleRecordDeleteClick(item)}
              />
            )}
            rowKey="id"
            rowSelection={listRowSelection}
            showHeader
          />

          <Pagination
            className="mt-4 justify-end"
            current={page}
            disabled={loading}
            pageSize={pageSize}
            showSizeChanger
            total={listTotal}
            onChange={handlePaginationChange}
          />
        </div>

        <AccessNewDrawer
          {...newDrawerProps}
          afterDataCreated={(data) => {
            setListData((prev) => [data, ...prev]);
            refreshData();
          }}
          usage={recordUsage(newDrawerProps.data?.reserve)}
        />
        <AccessEditDrawer
          {...editDrawerProps}
          afterDataUpdated={(data) => {
            setListData((prev) => prev.map((item) => (item.id === data.id ? { ...item, ...data } : item)));
          }}
          usage={recordUsage(editDrawerProps.data?.reserve)}
        />
      </div>
    </div>
  );
};

const AccessListItem = ({
  item,
  onClick,
  onActionEditClick,
  onActionDuplicateClick,
  onActionDeleteClick,
}: {
  item: AccessModel;
  index: number;
  onClick?: React.MouseEventHandler;
  onActionEditClick: React.MouseEventHandler;
  onActionDuplicateClick: React.MouseEventHandler;
  onActionDeleteClick: React.MouseEventHandler;
}) => {
  const { t } = useTranslation();

  const provider = getAccessProvider(item.provider);

  return (
    <div className="flex gap-4 overflow-hidden">
      <div className="flex-1 cursor-pointer overflow-hidden" onClick={onClick}>
        <div className="flex gap-x-4 gap-y-1 overflow-hidden">
          <Avatar shape="square" size={40} src={provider?.icon} />
          <div className="flex flex-1 flex-col gap-y-1">
            <div className="flex flex-1 flex-wrap items-center gap-x-2 gap-y-1">
              <div className="text-base">{item.name}</div>
              <Tag variant="filled">{t(provider?.name ?? item.provider)}</Tag>
            </div>
            <div className="w-full overflow-hidden">
              <div className="truncate text-xs text-foreground-muted">
                {t("common.text.updated_at.value", { datetime: dayjs(item.updated).format("YYYY-MM-DD HH:mm:ss") })}
              </div>
            </div>
          </div>
        </div>
      </div>
      <div>
        <ActionButton.Group
          dropdownButtonProps={{
            className: "text-foreground-muted hover:text-foreground",
            variant: "text",
          }}
        >
          <ActionButton
            className="text-foreground-muted hover:text-foreground"
            icon={<IconEdit size="1.25em" />}
            responsive="md"
            text={t("access.actions.edit.menu")}
            variant="text"
            onClick={onActionEditClick}
          />
          <ActionButton
            className="text-foreground-muted hover:text-foreground"
            icon={<IconBoxMultiple size="1.25em" />}
            responsive={false}
            text={t("access.actions.duplicate.menu")}
            variant="text"
            onClick={onActionDuplicateClick}
          />
          <ActionButton.Divider />
          <ActionButton
            color="danger"
            icon={<IconTrash size="1.25em" />}
            responsive="md"
            text={t("access.actions.delete.menu")}
            variant="text"
            onClick={onActionDeleteClick}
          />
        </ActionButton.Group>
      </div>
    </div>
  );
};

export default AccessList;
