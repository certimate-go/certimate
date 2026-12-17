import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router-dom";
import {
  IconBrowserShare,
  IconCirclePlus,
  IconDots,
  IconEraser,
  IconIdBadge2,
  IconMail,
  IconPlus,
  IconReload,
  IconRobot,
  IconTrash,
} from "@tabler/icons-react";
import { useRequest } from "ahooks";
import { App, Button, Dropdown, Flex, Input, Pagination, Tooltip } from "antd";
import dayjs from "dayjs";
import { ClientResponseError } from "pocketbase";

import { get as getACMEAccount, list as listACMEAccounts, remove as removeACMEAccount } from "@/api/collections/acmeaccount";
import ACMEAccountDetailDrawer from "@/components/acme/ACMEAccountDetailDrawer";
import ACMEAccountNewDrawer from "@/components/acme/ACMEAccountNewDrawer";
import DataList, { type DataListRowSelection } from "@/components/DataList";
import Empty from "@/components/Empty";
import PageHeader from "@/components/PageHeader";
import SelectDropButton from "@/components/SelectDropButton";
import Show from "@/components/Show";
import SortDropButton from "@/components/SortDropButton";
import { type ACMEAccountModel } from "@/domain/acmeaccount";
import { caProvidersMap } from "@/domain/provider";
import { usePaginationParams } from "@/hooks";
import { mergeCls } from "@/utils/css";
import { unwrapErrMsg } from "@/utils/error";
import { type SortDirectionType, decodeSorter, encodeSorter } from "@/utils/sort";

const ACMEAccounts = () => {
  const [searchParams, setSearchParams] = useSearchParams();

  const { t } = useTranslation();

  const { modal, notification } = App.useApp();

  const [filters, setFilters] = useState<Record<string, unknown>>(() => {
    return {
      keyword: searchParams.get("keyword"),
      ca: searchParams.get("ca") || void 0,
    };
  });
  const filtersHasValue = Object.keys(filters).some((key) => !!filters[key]);
  const [sorters, setSorters] = useState<{ field: string; direction: SortDirectionType }>(() => {
    const sorter = decodeSorter(searchParams.get("sortBy"));
    return { field: sorter.value || "created", direction: sorter.direction || "desc" };
  });
  const [keyword, setKeyword] = useState<string>(() => filters["keyword"] as string);
  const { page, pageSize, setPage, setPageSize } = usePaginationParams({ syncUrl: true });

  const [listData, setListData] = useState<ACMEAccountModel[]>([]);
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
    () => {
      return listACMEAccounts({
        page,
        perPage: pageSize,
        keyword: filters["keyword"] as string,
        ca: filters["ca"] as string,
        sort: encodeSorter(sorters.field, sorters.direction),
      });
    },
    {
      refreshDeps: [filters, sorters, page, pageSize],
      onBefore: () => {
        setSearchParams(
          (prev) => {
            const filterKeyword = filters["keyword"] as string;
            if (filterKeyword) prev.set("keyword", filterKeyword);
            else prev.delete("keyword");

            const filterCA = filters["ca"] as string;
            if (filterCA) prev.set("ca", filterCA);
            else prev.delete("ca");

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

  const handleSearch = (value?: string) => {
    setFilters((prev) => ({ ...prev, keyword: value?.trim() }));
    setPage(1);
  };

  const handleFilterCAChange = (value?: string) => {
    setFilters((prev) => ({ ...prev, ca: value || void 0 }));
    setPage(1);
  };

  const handleFilterReset = () => {
    setFilters({});
    setKeyword("");
    setPage(1);
  };

  const handleSorterChange = (value: string, direction: SortDirectionType) => {
    setSorters({ field: value, direction });
    setPage(1);
  };

  const handlePaginationChange = (nextPage: number, nextPageSize: number) => {
    if (loading) return;

    setPage(nextPage);
    setPageSize(nextPageSize);
  };

  const handleReloadClick = () => {
    if (loading) return;

    refreshData();
  };

  const { drawerProps: newDrawerProps, ...newDrawer } = ACMEAccountNewDrawer.useDrawer();
  const { drawerProps: detailDrawerProps, ...detailDrawer } = ACMEAccountDetailDrawer.useDrawer();

  const handleRecordCreateClick = () => {
    newDrawer.open({ data: { ca: filters["ca"] as string } });
  };

  const handleRecordDetailClick = async (account: ACMEAccountModel) => {
    const drawer = detailDrawer.open({ data: account, loading: true });
    getACMEAccount(account.id).then((data) => {
      drawer.safeUpdate({ data, loading: false });
    });
  };

  const handleRecordDeleteClick = async (account: ACMEAccountModel) => {
    modal.confirm({
      title: <div className="text-error">{t("acme.accounts.actions.delete.modal.title", { name: account.email })}</div>,
      content: <div dangerouslySetInnerHTML={{ __html: t("acme.accounts.actions.delete.modal.content") }} />,
      icon: (
        <span className="anticon" role="img">
          <IconTrash color="var(--color-error)" size="1em" />
        </span>
      ),
      okText: t("common.button.confirm"),
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          const resp = await removeACMEAccount(account);
          if (resp) {
            setListData((prev) => prev.filter((item) => item.id !== account.id));
            setListTotal((prev) => prev - 1);
            setListSelectedRowKeys((prev) => prev.filter((key) => key !== account.id));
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
    const selectedAccounts = listData.filter((item) => listSelectedRowKeys.includes(item.id));
    if (selectedAccounts.length === 0) {
      return;
    }

    modal.confirm({
      title: <div className="text-error">{t("acme.accounts.actions.batch_delete.modal.title")}</div>,
      content: <div dangerouslySetInnerHTML={{ __html: t("acme.accounts.actions.batch_delete.modal.content", { count: selectedAccounts.length }) }} />,
      icon: (
        <span className="anticon" role="img">
          <IconTrash color="var(--color-error)" size="1em" />
        </span>
      ),
      okText: t("common.button.confirm"),
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          const resp = await removeACMEAccount(selectedAccounts);
          if (resp) {
            setListData((prev) => prev.filter((item) => !listSelectedRowKeys.includes(item.id)));
            setListTotal((prev) => prev - selectedAccounts.length);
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
          title={t("acme.accounts.heading")}
          description={t("acme.accounts.subheading")}
          extra={{
            primary: (
              <>
                <Button className="flex-1 sm:flex-none" icon={<IconPlus size="1.25em" />} size="large" type="primary" onClick={handleRecordCreateClick}>
                  <span className="text-sm">{t("acme.accounts.actions.create.button")}</span>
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
        <div className="flex flex-wrap items-center gap-2 overflow-hidden sm:flex-nowrap sm:gap-4">
          <div className="w-full flex-1 sm:w-auto md:max-w-160">
            <Input.Search
              classNames={{
                input: "text-sm! placeholder:text-sm!",
              }}
              allowClear
              disabled={loading}
              placeholder={t("acme.accounts.actions.search.input.placeholder")}
              size="large"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              onSearch={handleSearch}
            />
          </div>
          <div className="flex w-full items-center gap-4 sm:w-auto">
            <div className="max-w-full min-w-32 flex-1 sm:max-w-48 sm:flex-auto md:max-w-60">
              <SelectDropButton
                className={mergeCls("w-full text-sm", { ["text-foreground-muted"]: !filters["ca"] })}
                allowClear
                disabled={loading}
                options={[
                  {
                    value: "",
                    icon: <IconIdBadge2 className="block size-full" />,
                    label: t("acme.accounts.props.ca.any"),
                  },
                  ...Array.from(caProvidersMap.values()).map((e) => ({
                    value: e.type,
                    icon: <img className="block size-full" src={caProvidersMap.get(e.type)!.icon} />,
                    label: t(e.name),
                  })),
                ]}
                placeholder={
                  <div className="flex items-center gap-2 overflow-hidden">
                    <IconIdBadge2 size="1.25em" />
                    <span className="flex-1 truncate">{t("acme.accounts.actions.search.filter.ca.placeholder")}</span>
                  </div>
                }
                size="large"
                value={filters["ca"] as string}
                onChange={handleFilterCAChange}
              />
            </div>
            {filtersHasValue && (
              <div>
                <Button
                  className="text-foreground-muted hover:text-foreground"
                  disabled={loading}
                  icon={<IconEraser size="1.25em" />}
                  size="large"
                  onClick={handleFilterReset}
                />
              </div>
            )}
          </div>
        </div>

        <div className="relative mt-4">
          <DataList<ACMEAccountModel>
            styles={{ header: { paddingTop: "0.75rem", paddingBottom: "0.75rem" } }}
            items={listData}
            empty={
              <Empty
                className="py-24"
                title={loadError ? t("common.text.nodata_failed") : t("acme.accounts.text.nodata")}
                description={loadError ? unwrapErrMsg(loadError) : t("acme.accounts.text.nodata_description")}
                icon={<IconRobot size={24} />}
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
                        {t("acme.accounts.actions.create.button")}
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
                        { value: "created", label: t("acme.accounts.actions.search.sorter.created_at.label") },
                        { value: "updated", label: t("acme.accounts.actions.search.sorter.updated_at.label") },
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
              <ACMEAccountListItem
                item={item}
                index={index}
                onClick={() => handleRecordDetailClick(item)}
                onActionViewClick={() => handleRecordDetailClick(item)}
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
      </div>

      <ACMEAccountNewDrawer
        {...newDrawerProps}
        afterDataCreated={(data) => {
          setListData((prev) => [data, ...prev]);
          refreshData();
        }}
      />
      <ACMEAccountDetailDrawer
        {...detailDrawerProps}
        afterDataUpdated={(data) => {
          setListData((prev) => prev.map((item) => (item.id === data.id ? { ...item, ...data } : item)));
        }}
      />
    </div>
  );
};

const ACMEAccountListItem = ({
  item,
  onClick,
  onActionViewClick,
  onActionDeleteClick,
}: {
  item: ACMEAccountModel;
  index: number;
  onClick?: React.MouseEventHandler;
  onActionViewClick: React.MouseEventHandler;
  onActionDeleteClick: React.MouseEventHandler;
}) => {
  const { t } = useTranslation();

  const provider = caProvidersMap.get(item.ca);

  return (
    <div className="flex gap-4 overflow-hidden">
      <div className="flex-1 cursor-pointer overflow-hidden" onClick={onClick}>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <div className="flex w-full flex-auto items-center gap-x-2 overflow-hidden sm:w-auto sm:flex-1 md:flex-2">
            <img className="size-4" src={provider?.icon} />
            <div className="flex-1 truncate">{provider ? t(provider.name) : item.ca}</div>
          </div>
          <div className="flex w-full flex-auto items-center gap-x-2 overflow-hidden sm:w-auto sm:flex-1 md:flex-3">
            <IconMail className="size-4" stroke="1.5" />
            <div className="flex-1 truncate">{item.email}</div>
          </div>
          <div className="flex w-full items-center gap-x-2 overflow-hidden">
            <div className="size-4"></div>
            <div className="flex-1 truncate text-xs text-foreground-muted">
              {t("common.text.updated_at.value", { datetime: dayjs(item.updated).format("YYYY-MM-DD HH:mm:ss") })}
            </div>
          </div>
        </div>
      </div>
      <div>
        <div className="hidden md:flex md:items-center">
          <Tooltip title={t("acme.accounts.actions.view.menu")} mouseEnterDelay={1}>
            <Button
              className="text-foreground-muted hover:text-foreground"
              icon={<IconBrowserShare size="1.25em" />}
              variant="text"
              onClick={onActionViewClick}
            />
          </Tooltip>
          <Tooltip title={t("acme.accounts.actions.delete.menu")} mouseEnterDelay={1}>
            <Button color="danger" icon={<IconTrash size="1.25em" />} variant="text" onClick={onActionDeleteClick} />
          </Tooltip>
        </div>
        <div className="md:hidden">
          <Dropdown
            menu={{
              items: [
                {
                  key: "view",
                  label: t("acme.accounts.actions.view.menu"),
                  icon: <IconBrowserShare size="1.25em" />,
                  onClick: (e) => onActionViewClick(e.domEvent as React.MouseEvent),
                },
                {
                  type: "divider",
                },
                {
                  key: "delete",
                  label: t("acme.accounts.actions.delete.menu"),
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

export default ACMEAccounts;
