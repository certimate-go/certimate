import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate, useSearchParams } from "react-router-dom";
import { IconBoxMultiple, IconCirclePlus, IconDots, IconEdit, IconEraser, IconPlugConnected, IconPlus, IconReload, IconTrash } from "@tabler/icons-react";
import { useMount, useRequest } from "ahooks";
import { App, Avatar, Button, Dropdown, Flex, Input, Pagination, Segmented, Tag, Tooltip } from "antd";
import dayjs from "dayjs";
import { produce } from "immer";
import { ClientResponseError } from "pocketbase";

import { get as getAccess } from "@/api/collections/access";
import AccessEditDrawer, { type AccessEditDrawerProps } from "@/components/access/AccessEditDrawer";
import AccessNewDrawer from "@/components/access/AccessNewDrawer";
import DataList, { type DataListRowSelection } from "@/components/DataList";
import Empty from "@/components/Empty";
import PageHeader from "@/components/PageHeader";
import Show from "@/components/Show";
import SortDropButton from "@/components/SortDropButton";
import { type AccessModel } from "@/domain/access";
import { ACCESS_USAGES, getAccessProvider } from "@/domain/provider";
import { usePaginationParams, useZustandShallowSelector } from "@/hooks";
import { useAccessesStore } from "@/stores/access";
import { usePluginCatalogStore } from "@/stores/pluginCatalog";
import { unwrapErrMsg } from "@/utils/error";
import { type SortDirectionType, decodeSorter, encodeSorter } from "@/utils/sort";

type AccessUsages = NonNullable<AccessEditDrawerProps["usage"]>;

const AccessList = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const { t } = useTranslation();

  const { modal, notification } = App.useApp();

  const catalogVersion = usePluginCatalogStore((state) => state.version);

  const { fetchAccesses, deleteAccess } = useAccessesStore(useZustandShallowSelector(["loadedAtOnce", "fetchAccesses", "deleteAccess"]));
  useMount(() => {
    fetchAccesses().catch((err) => {
      if (err instanceof ClientResponseError && err.isAbort) {
        return;
      }

      console.error(err);
      notification.error({ title: t("common.text.request_error"), description: unwrapErrMsg(err) });
    });
  });

  const [filters, setFilters] = useState<Record<string, unknown>>(() => {
    return {
      usage: searchParams.get("usage") || ("dns-hosting" satisfies AccessUsages),
      keyword: searchParams.get("keyword"),
    };
  });
  const filtersHasValue = Object.keys(filters).some((key) => !!filters[key]);
  const [sorters, setSorters] = useState<{ field: string; direction: SortDirectionType }>(() => {
    const sorter = decodeSorter(searchParams.get("sortBy"));
    return { field: sorter.value || "created", direction: sorter.direction || "desc" };
  });
  const [keyword, setKeyword] = useState<string>(() => filters["keyword"] as string);
  const { page, pageSize, setPage, setPageSize } = usePaginationParams({ syncUrl: true });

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
        .filter((e) => {
          const keyword = (filters["keyword"] as string | undefined)?.trim();
          if (keyword) {
            return e.id === keyword || e.name.includes(keyword);
          }

          return true;
        })
        .filter((e) => {
          const provider = getAccessProvider(e.provider);
          switch (filters["usage"] as AccessUsages) {
            case "dns":
              return !e.reserve && provider?.usages?.includes(ACCESS_USAGES.DNS);
            case "hosting":
              return !e.reserve && provider?.usages?.includes(ACCESS_USAGES.HOSTING);
            case "dns-hosting":
              return !e.reserve;
            case "ca":
              return e.reserve === "ca" && provider?.usages?.includes(ACCESS_USAGES.CA);
            case "notification":
              return e.reserve === "notif";
          }
        })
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
      refreshDeps: [filters, sorters, page, pageSize, catalogVersion],
      onBefore: () => {
        setSearchParams(
          (prev) => {
            const filterUsage = filters["usage"] as string;
            if (filterUsage) prev.set("usage", filterUsage);
            else prev.delete("usage");

            const filterKeyword = filters["keyword"] as string;
            if (filterKeyword) prev.set("keyword", filterKeyword);
            else prev.delete("keyword");

            const sorter = encodeSorter(sorters.field, sorters.direction);
            if (sorter) prev.set("sortBy", sorter);
            else prev.delete("sortBy");

            prev.set("page", page.toString());
            prev.set("perPage", pageSize.toString());

            return prev;
          },
          { replace: true }
        );
      },
      onSuccess: (res) => {
        setListData(res.items);
        setListTotal(res.totalItems);
        setListSelectedRowKeys([]);
      },
      onError: (err) => {
        if (err instanceof ClientResponseError && err.isAbort) {
          return;
        }

        console.error(err);
        notification.error({ title: t("common.text.request_error"), description: unwrapErrMsg(err) });

        throw err;
      },
    }
  );

  const handleSearch = (value: string) => {
    setFilters((prev) => ({ ...prev, keyword: value?.trim() }));
    setPage(1);
  };

  const handleFilterUsageChange = (value?: string) => {
    setFilters((prev) => ({ ...prev, usage: value }));
    setPage(1);
  };

  const handleFilterReset = () => {
    setFilters((prev) => ({ usage: prev["usage"] }));
    setKeyword("");
    setPage(1);
  };

  const handleSorterChange = (value: string, direction: SortDirectionType) => {
    setSorters({ field: value, direction });
    setPage(1);
  };

  const handlePaginationChange = (page: number, pageSize: number) => {
    if (loading) return;

    setPage(page);
    setPageSize(pageSize);
  };

  const handleReloadClick = () => {
    if (loading) return;

    refreshData();
  };

  const { drawerProps: newDrawerProps, ...newDrawer } = AccessNewDrawer.useDrawer();
  const { drawerProps: editDrawerProps, ...editDrawer } = AccessEditDrawer.useDrawer();

  const handleRecordCreateClick = () => {
    navigate(`/accesses/new?usage=${filters["usage"]}`);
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
      title: <div className="text-error">{t("access.actions.delete.modal.title", { name: access.name })}</div>,
      content: <div dangerouslySetInnerHTML={{ __html: t("access.actions.delete.modal.content") }} />,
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
      title: <div className="text-error">{t("access.actions.batch_delete.modal.title")}</div>,
      content: <div dangerouslySetInnerHTML={{ __html: t("access.actions.batch_delete.modal.content", { count: selectedAccesses.length }) }} />,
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
                <Button icon={<IconReload size="1.25em" />} loading={loading} size="large" onClick={handleReloadClick} />
              </>
            ),
          }}
        />
      </div>

      <div className="container">
        <div className="flex flex-wrap items-center gap-4 overflow-hidden sm:flex-nowrap sm:gap-2">
          <div className="w-full flex-1 sm:w-auto md:max-w-160">
            <Input.Search
              classNames={{
                input: "text-sm! placeholder:text-sm!",
              }}
              allowClear
              disabled={loading}
              placeholder={t("access.actions.search.input.placeholder")}
              size="large"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              onSearch={handleSearch}
            />
          </div>
        </div>

        <div className="mt-4">
          <Segmented<AccessUsages>
            className="w-full shadow-sm sm:w-auto"
            classNames={{
              item: "sm:px-2 w-full sm:w-auto",
              label: "text-sm! leading-[36px]",
            }}
            options={[
              { value: "dns-hosting", label: t("access.props.usage.dns_hosting") },
              { value: "notification", label: t("access.props.usage.notification") },
              { value: "ca", label: t("access.props.usage.ca") },
            ]}
            size="large"
            value={filters["usage"] as AccessUsages}
            onChange={handleFilterUsageChange}
          />
        </div>

        <div className="relative mt-4">
          <DataList<AccessModel>
            styles={{ header: { paddingTop: "0.75rem", paddingBottom: "0.75rem" } }}
            items={listData}
            empty={
              <Empty
                className="py-24"
                title={loadError ? t("common.text.nodata_failed") : t("access.text.nodata")}
                description={loadError ? unwrapErrMsg(loadError) : t("access.text.nodata_description")}
                icon={<IconPlugConnected size={24} />}
                extra={
                  loadError ? (
                    <Button className="text-inherit" icon={<IconReload size="1.25em" />} onClick={handleReloadClick}>
                      {t("common.button.reload")}
                    </Button>
                  ) : (
                    <Flex align="center" justify="center" gap="small">
                      {filtersHasValue && (
                        <Button className="text-inherit" icon={<IconEraser size="1.25em" />} onClick={handleFilterReset}>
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
            onShowSizeChange={handlePaginationChange}
          />
        </div>

        <AccessNewDrawer
          {...newDrawerProps}
          afterDataCreated={(data) => {
            setListData((prev) => [data, ...prev]);
            refreshData();
          }}
          usage={filters["usage"] as AccessUsages}
        />
        <AccessEditDrawer
          {...editDrawerProps}
          afterDataUpdated={(data) => {
            setListData((prev) => prev.map((item) => (item.id === data.id ? { ...item, ...data } : item)));
          }}
          usage={filters["usage"] as AccessUsages}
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
        <div className="hidden md:flex md:items-center">
          <Tooltip title={t("access.actions.edit.menu")} mouseEnterDelay={1}>
            <Button className="text-foreground-muted hover:text-foreground" icon={<IconEdit size="1.25em" />} variant="text" onClick={onActionEditClick} />
          </Tooltip>
          <Tooltip title={t("access.actions.duplicate.menu")} mouseEnterDelay={1}>
            <Button
              className="text-foreground-muted hover:text-foreground"
              icon={<IconBoxMultiple size="1.25em" />}
              variant="text"
              onClick={onActionDuplicateClick}
            />
          </Tooltip>
          <Tooltip title={t("access.actions.delete.menu")} mouseEnterDelay={1}>
            <Button color="danger" icon={<IconTrash size="1.25em" />} variant="text" onClick={onActionDeleteClick} />
          </Tooltip>
        </div>
        <div className="md:hidden">
          <Dropdown
            menu={{
              items: [
                {
                  key: "edit",
                  label: t("access.actions.edit.menu"),
                  icon: <IconEdit size="1.25em" />,
                  onClick: (e) => onActionEditClick(e.domEvent as React.MouseEvent),
                },
                {
                  key: "duplicate",
                  label: t("access.actions.duplicate.menu"),
                  icon: <IconBoxMultiple size="1.25em" />,
                  onClick: (e) => onActionDuplicateClick(e.domEvent as React.MouseEvent),
                },
                {
                  type: "divider",
                },
                {
                  key: "delete",
                  label: t("access.actions.delete.menu"),
                  danger: true,
                  icon: <IconTrash size="1.25em" />,
                  onClick: (e) => onActionDeleteClick(e.domEvent as React.MouseEvent),
                },
              ],
            }}
            trigger={["click"]}
          >
            <Button className="text-foreground-muted hover:text-foreground" icon={<IconDots size="1.25em" />} type="text" />
          </Dropdown>
        </div>
      </div>
    </div>
  );
};

export default AccessList;
