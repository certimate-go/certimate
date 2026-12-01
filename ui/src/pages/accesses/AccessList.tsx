import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate, useSearchParams } from "react-router-dom";
import { IconCirclePlus, IconCopy, IconDots, IconEdit, IconPlugConnected, IconPlus, IconReload, IconTrash } from "@tabler/icons-react";
import { useMount, useRequest } from "ahooks";
import { App, Avatar, Button, Dropdown, Input, Skeleton, Space, Table, type TableProps, Tabs, Typography, theme } from "antd";
import dayjs from "dayjs";
import { produce } from "immer";
import { ClientResponseError } from "pocketbase";

import AccessEditDrawer, { type AccessEditDrawerProps } from "@/components/access/AccessEditDrawer";
import CopyableText from "@/components/CopyableText";
import Empty from "@/components/Empty";
import Show from "@/components/Show";
import { type AccessModel } from "@/domain/access";
import { ACCESS_USAGES, getAccessProvider } from "@/domain/provider";
import { useAppSettings, useZustandShallowSelector } from "@/hooks";
import { get as getAccess } from "@/repository/access";
import { useAccessesStore } from "@/stores/access";
import { usePluginCatalogStore } from "@/stores/pluginCatalog";
import { unwrapErrMsg } from "@/utils/error";

type AccessUsages = AccessEditDrawerProps["usage"];

const AccessList = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const { t } = useTranslation();

  const { token: themeToken } = theme.useToken();

  const { modal, notification } = App.useApp();

  const catalogVersion = usePluginCatalogStore((state) => state.version);
  const { appSettings: globalAppSettings } = useAppSettings();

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
  const [page, setPage] = useState<number>(() => parseInt(+searchParams.get("page")! + "") || 1);
  const [pageSize, setPageSize] = useState<number>(() => parseInt(+searchParams.get("perPage")! + "") || globalAppSettings.defaultPerPage!);

  const [tableData, setTableData] = useState<AccessModel[]>([]);
  const [tableTotal, setTableTotal] = useState<number>(0);
  const [tableSelectedRowKeys, setTableSelectedRowKeys] = useState<string[]>([]);
  const tableColumns: TableProps<AccessModel>["columns"] = [
    {
      key: "id",
      title: "ID",
      width: 160,
      render: (_, record) => {
        return (
          <div onClick={(e) => e.stopPropagation()}>
            <CopyableText className="font-mono">{record.id}</CopyableText>
          </div>
        );
      },
    },
    {
      key: "name",
      title: t("access.props.name"),
      render: (_, record) => {
        const provider = getAccessProvider(record.provider);
        return (
          <div className="flex max-w-full items-center gap-4 overflow-hidden">
            <Avatar shape="square" size={28} src={provider?.icon} />
            <div className="flex max-w-full flex-col gap-1 truncate">
              <Typography.Text ellipsis>{record.name || "\u00A0"}</Typography.Text>
              <Typography.Text ellipsis type="secondary">
                {t(provider?.name ?? record.provider)}
              </Typography.Text>
            </div>
          </div>
        );
      },
    },
    {
      key: "createdAt",
      title: t("access.props.created_at"),
      ellipsis: true,
      render: (_, record) => {
        return dayjs(record.created!).format("YYYY-MM-DD HH:mm:ss");
      },
    },
    {
      key: "$action",
      align: "end",
      fixed: "right",
      width: 64,
      render: (_, record) => (
        <Dropdown
          menu={{
            items: [
              {
                key: "edit",
                label: t("access.action.modify.menu"),
                icon: (
                  <span className="anticon scale-125">
                    <IconEdit size="1em" />
                  </span>
                ),
                onClick: () => {
                  handleRecordDetailClick(record);
                },
              },
              {
                key: "duplicate",
                label: t("access.action.duplicate.menu"),
                icon: (
                  <span className="anticon scale-125">
                    <IconCopy size="1em" />
                  </span>
                ),
                onClick: () => {
                  handleRecordDuplicateClick(record);
                },
              },
              {
                type: "divider",
              },
              {
                key: "delete",
                label: t("access.action.delete.menu"),
                danger: true,
                icon: (
                  <span className="anticon scale-125">
                    <IconTrash size="1em" />
                  </span>
                ),
                onClick: () => {
                  handleRecordDeleteClick(record);
                },
              },
            ],
          }}
          trigger={["click"]}
        >
          <Button icon={<IconDots size="1.25em" />} type="text" />
        </Dropdown>
      ),
      onCell: () => {
        return {
          onClick: (e) => {
            e.stopPropagation();
          },
        };
      },
    },
  ];
  const tableRowSelection: TableProps<AccessModel>["rowSelection"] = {
    fixed: true,
    selectedRowKeys: tableSelectedRowKeys,
    renderCell(checked, _, index, node) {
      if (!checked) {
        return (
          <div className="group/selection">
            <div className="group-hover/selection:hidden">{(page - 1) * pageSize + index + 1}</div>
            <div className="hidden group-hover/selection:block">{node}</div>
          </div>
        );
      }
      return node;
    },
    onCell: () => {
      return {
        onClick: (e) => {
          e.stopPropagation();
        },
      };
    },
    onChange: (keys) => {
      setTableSelectedRowKeys(keys as string[]);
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
              return !e.reserve && (provider?.usages?.includes(ACCESS_USAGES.DNS) || provider?.usages?.includes(ACCESS_USAGES.HOSTING));
            case "ca":
              return e.reserve === "ca" && provider?.usages?.includes(ACCESS_USAGES.CA);
            case "notification":
              return e.reserve === "notif";
          }
        });
      return Promise.resolve({
        items: items.slice(startIdx, endIdx),
        totalItems: items.length,
      });
    },
    {
      refreshDeps: [filters, page, pageSize, catalogVersion],
      onBefore: () => {
        setSearchParams((prev) => {
          if (filters["keyword"]) {
            prev.set("keyword", filters["keyword"] as string);
          } else {
            prev.delete("keyword");
          }

          prev.set("usage", filters["usage"] as string);

          prev.set("page", page.toString());
          prev.set("perPage", pageSize.toString());

          return prev;
        });
      },
      onSuccess: (res) => {
        setTableData(res.items);
        setTableTotal(res.totalItems);
        setTableSelectedRowKeys([]);
      },
    }
  );

  const handleTabChange = (key: string) => {
    setFilters((prev) => ({ ...prev, usage: key }));
    setPage(1);
  };

  const handleSearch = (value: string) => {
    setFilters((prev) => ({ ...prev, keyword: value }));
    setPage(1);
  };

  const handleReloadClick = () => {
    if (loading) return;

    refreshData();
  };

  const handlePaginationChange = (page: number, pageSize: number) => {
    setPage(page);
    setPageSize(pageSize);
  };

  const handleCreateClick = () => {
    navigate(`/accesses/new?usage=${filters["usage"]}`);
  };

  const { drawerProps: createDrawerProps, ...createDrawer } = AccessEditDrawer.useDrawer();
  const { drawerProps: detailDrawerProps, ...detailDrawer } = AccessEditDrawer.useDrawer();

  const handleRecordDetailClick = (access: AccessModel) => {
    const drawer = detailDrawer.open({ data: access, loading: true });
    getAccess(access.id).then((data) => {
      drawer.safeUpdate({ data, loading: false });
    });
  };

  const handleRecordDuplicateClick = (access: AccessModel) => {
    const copier = (data: AccessModel) =>
      produce(data, (draft) => {
        draft.id = (void 0)!;
        draft.created = (void 0)!;
        draft.updated = (void 0)!;
        draft.name = `${data.name}-copy`;
        return draft;
      });
    getAccess(access.id).then((data) => {
      createDrawer.open({ data: copier(data) });
    });
  };

  const handleRecordDeleteClick = async (access: AccessModel) => {
    modal.confirm({
      title: <span className="text-error">{t("access.action.delete.modal.title", { name: access.name })}</span>,
      content: <span dangerouslySetInnerHTML={{ __html: t("access.action.delete.modal.content") }} />,
      icon: (
        <span className="anticon" role="img">
          <IconTrash className="text-error" size="1em" />
        </span>
      ),
      okText: t("common.button.confirm"),
      okButtonProps: { danger: true },
      onOk: async () => {
        // TODO: 有关联数据的不允许被删除
        try {
          await deleteAccess(access);
          refreshData();
        } catch (err) {
          console.error(err);
          notification.error({ title: t("common.text.request_error"), description: unwrapErrMsg(err) });
        }
      },
    });
  };

  const handleBatchDeleteClick = () => {
    const records = tableData.filter((item) => tableSelectedRowKeys.includes(item.id));
    if (records.length === 0) {
      return;
    }

    modal.confirm({
      title: <span className="text-error">{t("access.action.batch_delete.modal.title")}</span>,
      content: <span dangerouslySetInnerHTML={{ __html: t("access.action.batch_delete.modal.content", { count: records.length }) }} />,
      icon: (
        <span className="anticon" role="img">
          <IconTrash className="text-error" size="1em" />
        </span>
      ),
      okText: t("common.button.confirm"),
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          const resp = await deleteAccess(records);
          if (resp) {
            setTableData((prev) => prev.filter((item) => !records.some((record) => record.id === item.id)));
            setTableTotal((prev) => prev - records.length);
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
      <div className="container mb-4 flex flex-wrap gap-2 md:flex-nowrap md:gap-4">
        <div className="w-full flex-1 md:flex-auto">
          <h1 className="text-2xl/normal font-medium text-foreground/80">{t("access.page.heading")}</h1>
          <p className="text-sm text-foreground/70">{t("access.page.subheading")}</p>
        </div>
        <div className="flex w-full justify-start gap-2 md:w-auto md:flex-1 md:justify-end">
          <Button icon={<IconReload size="1.25em" stroke="1.5" />} loading={loading} size="large" onClick={handleReloadClick}></Button>
          <Button icon={<IconPlus size="1.25em" />} size="large" type="primary" onClick={handleCreateClick}>
            <span className="text-sm">{t("access.action.create.button")}</span>
          </Button>
        </div>
      </div>

      <div className="container">
        <div className="flex items-center justify-between gap-2 md:gap-4">
          <div className="flex-1">
            <Input.Search
              classNames={{
                input: "!text-sm !placeholder:text-sm",
              }}
              allowClear
              defaultValue={filters["keyword"] as string}
              placeholder={t("access.action.search.input.placeholder")}
              size="large"
              onSearch={handleSearch}
            />
          </div>
        </div>

        <Tabs
          className="mt-2"
          classNames={{
            header: "px-[2px]",
          }}
          activeKey={filters["usage"] as string}
          items={[
            {
              key: "dns-hosting",
              label: t("access.props.usage.dns_hosting"),
            },
            {
              key: "notification",
              label: t("access.props.usage.notification"),
            },
            {
              key: "ca",
              label: t("access.props.usage.ca"),
            },
          ]}
          size="large"
          onChange={(key) => handleTabChange(key)}
        />

        <div className="relative">
          <Table<AccessModel>
            columns={tableColumns}
            dataSource={tableData}
            loading={loading}
            locale={{
              emptyText: loading ? (
                <Skeleton />
              ) : (
                <Empty
                  className="py-24"
                  title={loadError ? t("common.text.nodata_failed") : t("access.text.nodata")}
                  description={loadError ? unwrapErrMsg(loadError) : t("access.text.nodata_description")}
                  icon={<IconPlugConnected size={24} />}
                  extra={
                    loadError ? (
                      <Button ghost icon={<IconReload size="1.25em" />} type="primary" onClick={handleReloadClick}>
                        {t("common.button.reload")}
                      </Button>
                    ) : (
                      <Button icon={<IconCirclePlus size="1.25em" />} type="primary" onClick={handleCreateClick}>
                        {t("access.text.nodata_button")}
                      </Button>
                    )
                  }
                />
              ),
            }}
            pagination={{
              current: page,
              pageSize: pageSize,
              total: tableTotal,
              showSizeChanger: true,
              onChange: handlePaginationChange,
              onShowSizeChange: handlePaginationChange,
            }}
            rowClassName="cursor-pointer"
            rowKey={(record) => record.id}
            rowSelection={tableRowSelection}
            scroll={{ x: "max(100%, 960px)" }}
            onRow={(record) => ({
              onClick: () => {
                handleRecordDetailClick(record);
              },
            })}
          />

          <Show when={tableSelectedRowKeys.length > 0}>
            <div
              className="absolute top-0 right-0 left-[32px] z-10 h-[54px]"
              style={{
                left: "32px", // Match the width of the table row selection checkbox
                height: "54px", // Match the height of the table header
                background: themeToken.Table?.headerBg ?? themeToken.colorBgElevated,
              }}
            >
              <div className="flex size-full items-center justify-end gap-x-2 overflow-hidden px-4 py-2">
                <Button danger ghost onClick={handleBatchDeleteClick}>
                  {t("common.button.delete")}
                </Button>
              </div>
            </div>
          </Show>
        </div>

        <AccessEditDrawer afterSubmit={() => refreshData()} mode="create" usage={filters["usage"] as AccessUsages} {...createDrawerProps} />
        <AccessEditDrawer afterSubmit={() => refreshData()} mode="modify" usage={filters["usage"] as AccessUsages} {...detailDrawerProps} />
      </div>
    </div>
  );
};

export default AccessList;
