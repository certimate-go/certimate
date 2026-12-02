import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { IconBrowserShare, IconCertificate, IconChevronRight, IconDots, IconExternalLink, IconReload, IconShieldCancel, IconTrash } from "@tabler/icons-react";
import { useRequest } from "ahooks";
import { App, Button, Dropdown, Input, Segmented, Select, Skeleton, Table, type TableProps, Tag, Tooltip, Typography, theme } from "antd";
import dayjs from "dayjs";
import { ClientResponseError } from "pocketbase";

import { revoke as revokeCertificate } from "@/api/certificates";
import CertificateDetailDrawer from "@/components/certificate/CertificateDetailDrawer";
import Empty from "@/components/Empty";
import PageHeader from "@/components/PageHeader";
import Show from "@/components/Show";
import { CERTIFICATE_SOURCES } from "@/domain/certificate";
import { useAppSettings } from "@/hooks";
import {
  type CertificateListItem,
  type CertificateListState,
  certificateListStateSchema,
  get as getCertificate,
  list as listCertificates,
  remove as removeCertificate,
} from "@/repository/certificate";
import { unwrapErrMsg } from "@/utils/error";

const CertificateList = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const workflowScopeId = searchParams.get("workflow") ?? "";

  const { t } = useTranslation();

  const { token: themeToken } = theme.useToken();

  const { message, modal, notification } = App.useApp();

  const { appSettings: globalAppSettings } = useAppSettings();

  const [filters, setFilters] = useState(() => {
    return {
      keyword: searchParams.get("keyword") ?? "",
      state: certificateListStateSchema.catch("").parse(searchParams.get("state")),
    };
  });
  const [sorter, setSorter] = useState<ArrayElement<Parameters<NonNullable<TableProps<CertificateListItem>["onChange"]>>[2]>>(() => {
    return {};
  });
  const [page, setPage] = useState<number>(() => parseInt(+searchParams.get("page")! + "") || 1);
  const [pageSize, setPageSize] = useState<number>(() => parseInt(+searchParams.get("perPage")! + "") || globalAppSettings.defaultPerPage!);

  const [tableData, setTableData] = useState<CertificateListItem[]>([]);
  const [tableTotal, setTableTotal] = useState<number>(0);
  const [tableSelectedRowKeys, setTableSelectedRowKeys] = useState<string[]>([]);
  const tableColumns: TableProps<CertificateListItem>["columns"] = [
    {
      key: "subjectName",
      title: t("certificate.props.subject_name"),
      width: 200,
      render: (_, record) => {
        return (
          <div className="flex max-w-full flex-col truncate">
            <Typography.Text delete={record.isRevoked} ellipsis>
              {record.subjectName || "—"}
            </Typography.Text>
          </div>
        );
      },
    },
    {
      key: "subjectAltNames",
      title: t("certificate.props.subject_alt_names"),
      width: 300,
      render: (_, record) => {
        const names = record.subjectAltNames ? record.subjectAltNames.split(";") : [];
        const visibleNames = names.slice(0, 3);
        const hiddenCount = names.length - visibleNames.length;
        return (
          <div className="flex max-w-full items-baseline gap-1 truncate">
            {names.length > 0 ? (
              <Typography.Text className="min-w-0 flex-1" delete={record.isRevoked} ellipsis>
                {visibleNames.join("; ")}
              </Typography.Text>
            ) : (
              <Typography.Text className="min-w-0 flex-1">—</Typography.Text>
            )}
            {hiddenCount > 0 && (
              <Typography.Text className="shrink-0" type="secondary">
                +{hiddenCount}
              </Typography.Text>
            )}
          </div>
        );
      },
    },
    {
      key: "validity",
      title: t("certificate.props.validity"),
      width: 216,
      sorter: true,
      sortOrder: sorter.columnKey === "validity" ? sorter.order : void 0,
      render: (_, record) => {
        const startsAt = dayjs(record.validityNotBefore);
        const expiresAt = dayjs(record.validityNotAfter);
        const isRevoked = record.isRevoked;
        const isExpired = record.expiryState === "expired";
        const isExpiringSoon = record.expiryState === "expiringSoon";
        const daysLeft = expiresAt.diff(dayjs(), "hour", true) / 24;
        const statusType = isRevoked || isExpired ? "danger" : isExpiringSoon ? "warning" : "secondary";
        const status = isRevoked
          ? t("certificate.props.revoked")
          : isExpired
            ? t("certificate.props.validity.expired")
            : daysLeft < 1
              ? t("certificate.props.validity.under_one_day")
              : t("certificate.props.validity.days_left", { count: Math.ceil(daysLeft) });
        const period =
          startsAt.isValid() && expiresAt.isValid()
            ? t("certificate.props.validity.period", {
                start: startsAt.format("YYYY-MM-DD HH:mm:ss"),
                end: expiresAt.format("YYYY-MM-DD HH:mm:ss"),
              })
            : undefined;

        return (
          <div className="flex flex-col items-start gap-0.5">
            {expiresAt.isValid() ? (
              <Tooltip title={period}>
                <time className="whitespace-nowrap tabular-nums" dateTime={expiresAt.toISOString()}>
                  {expiresAt.format("YYYY-MM-DD")}
                </time>
              </Tooltip>
            ) : (
              <Typography.Text type="secondary">—</Typography.Text>
            )}
            <div className="flex flex-wrap items-center gap-x-1.5 text-xs/4">
              <Typography.Text className="text-xs!" type={statusType}>
                {status}
              </Typography.Text>
              {(record.replacementId || isExpiringSoon) && (
                <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-foreground/60">
                  <span aria-hidden="true">·</span>
                  {record.replacementId ? (
                    <Button
                      aria-label={t("certificate.props.renewal.view_replacement")}
                      className="h-auto! gap-0.5! p-0! text-xs! text-foreground/65! hover:text-primary!"
                      color="default"
                      icon={<IconChevronRight aria-hidden="true" size="0.9em" />}
                      iconPlacement="end"
                      size="small"
                      variant="link"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleRecordDetailClick(record.replacementId);
                      }}
                    >
                      {t("certificate.props.renewal.replaced")}
                    </Button>
                  ) : (
                    t("certificate.props.renewal.no_replacement")
                  )}
                </span>
              )}
            </div>
          </div>
        );
      },
    },
    {
      key: "brand",
      title: t("certificate.props.brand"),
      render: (_, record) => (
        <div className="flex max-w-full flex-col gap-1 truncate">
          <Typography.Text ellipsis>{record.issuerOrg || "\u00A0"}</Typography.Text>
          <Typography.Text className="space-x-2" ellipsis>
            <span>{record.keyAlgorithm || "\u00A0"}</span>
            <span>{record.validationPolicy}</span>
          </Typography.Text>
        </div>
      ),
    },
    {
      key: "source",
      title: t("certificate.props.source"),
      render: (_, record) => {
        const workflowId = record.workflowRef;
        return (
          <div className="flex max-w-full flex-col gap-1 truncate">
            <Typography.Text ellipsis>{t(`certificate.props.source.${record.source}`)}</Typography.Text>
            {workflowId ? (
              <Typography.Text ellipsis type="secondary">
                <Link className="text-inherit!" to={`/workflows/${workflowId}`} onClick={(e) => e.stopPropagation()}>
                  {record.workflowName || <span className="font-mono">{`#${workflowId}`}</span>}
                </Link>
              </Typography.Text>
            ) : null}
          </div>
        );
      },
    },
    {
      key: "createdAt",
      title: t("certificate.props.created_at"),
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
                key: "view",
                label: t("certificate.action.view.menu"),
                icon: (
                  <span className="anticon scale-125">
                    <IconBrowserShare size="1em" />
                  </span>
                ),
                onClick: () => {
                  handleRecordDetailClick(record.id);
                },
              },
              {
                key: "revoke",
                label: t("certificate.action.revoke.menu"),
                danger: true,
                disabled: record.source !== CERTIFICATE_SOURCES.REQUEST || record.isRevoked,
                icon: (
                  <span className="anticon scale-125">
                    <IconShieldCancel size="1em" />
                  </span>
                ),
                onClick: () => {
                  handleRecordRevokeClick(record);
                },
              },
              {
                type: "divider",
              },
              {
                key: "delete",
                label: t("certificate.action.delete.menu"),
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
  const tableRowSelection: TableProps<CertificateListItem>["rowSelection"] = {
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
    () => {
      const { columnKey: sorterKey, order: sorterOrder } = sorter;
      let sort: string | undefined;
      sort = sorterKey === "validity" ? "validityNotAfter" : void 0;
      sort = sort && (sorterOrder === "ascend" ? `${sort}` : sorterOrder === "descend" ? `-${sort}` : void 0);

      return listCertificates({
        keyword: filters.keyword,
        state: filters.state,
        workflowId: workflowScopeId,
        sort: sort,
        page: page,
        perPage: pageSize,
      });
    },
    {
      refreshDeps: [filters, sorter, page, pageSize, workflowScopeId],
      onBefore: async () => {
        setSearchParams((prev) => {
          if (filters.keyword) {
            prev.set("keyword", filters.keyword);
          } else {
            prev.delete("keyword");
          }

          if (filters.state) {
            prev.set("state", filters.state);
          } else {
            prev.delete("state");
          }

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
    setFilters((prev) => ({ ...prev, keyword: value.trim() }));
    setPage(1);
  };

  const filterOptions: { label: string; value: CertificateListState }[] = [
    { label: t("certificate.props.validity.filter.all"), value: "" },
    { label: t("certificate.props.validity.filter.expiring_soon"), value: "expiringSoon" },
    { label: t("certificate.props.validity.filter.expiring_without_replacement"), value: "expiringWithoutReplacement" },
    { label: t("certificate.props.validity.filter.expired"), value: "expired" },
  ];
  const handleStateChange = (state: CertificateListState) => {
    setPage(1);
    setFilters((prev) => ({ ...prev, state }));
  };
  const isFiltered = !!(filters.state || filters.keyword || workflowScopeId);

  const handleClearWorkflow = () => {
    setPage(1);
    setSearchParams((prev) => {
      const params = new URLSearchParams(prev);
      params.delete("workflow");
      params.delete("page");
      return params;
    });
  };

  const handleReloadClick = () => {
    if (loading) return;

    refreshData();
  };

  const handlePaginationChange = (page: number, pageSize: number) => {
    setPage(page);
    setPageSize(pageSize);
  };

  const { drawerProps: detailDrawerProps, ...detailDrawer } = CertificateDetailDrawer.useDrawer();

  const handleRecordDetailClick = async (id: string) => {
    const drawer = detailDrawer.open(id);
    try {
      drawer.resolve(await getCertificate(id));
    } catch (err) {
      drawer.reject();
      notification.error({ title: t("common.text.request_error"), description: unwrapErrMsg(err) });
      refreshData();
    }
  };

  const handleRecordRevokeClick = (certificate: CertificateListItem) => {
    modal.confirm({
      title: <span className="text-error">{t("certificate.action.revoke.modal.title", { name: certificate.subjectAltNames })}</span>,
      content: <span dangerouslySetInnerHTML={{ __html: t("certificate.action.revoke.modal.content") }} />,
      icon: (
        <span className="anticon" role="img">
          <IconShieldCancel className="text-error" size="1em" />
        </span>
      ),
      okText: t("common.button.confirm"),
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          const resp = await revokeCertificate(certificate.id);
          if (resp) {
            message.success(t("common.text.operation_succeeded"));
            setTableData((prev) => prev.map((item) => (item.id === certificate.id ? { ...item, isRevoked: true } : item)));
            refreshData();
          }
        } catch (err) {
          console.error(err);
          notification.error({ title: t("common.text.request_error"), description: unwrapErrMsg(err) });
        }
      },
    });
  };

  const handleRecordDeleteClick = (certificate: CertificateListItem) => {
    modal.confirm({
      title: <span className="text-error">{t("certificate.action.delete.modal.title", { name: certificate.subjectAltNames })}</span>,
      content: <span dangerouslySetInnerHTML={{ __html: t("certificate.action.delete.modal.content") }} />,
      icon: (
        <span className="anticon" role="img">
          <IconTrash className="text-error" size="1em" />
        </span>
      ),
      okText: t("common.button.confirm"),
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          const resp = await removeCertificate(certificate);
          if (resp) {
            setTableSelectedRowKeys((prev) => prev.filter((key) => key !== certificate.id));
            setTableData((prev) => prev.filter((item) => item.id !== certificate.id));
            setTableTotal((prev) => prev - 1);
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
    const records = tableData.filter((item) => tableSelectedRowKeys.includes(item.id));
    if (records.length === 0) {
      return;
    }

    modal.confirm({
      title: <span className="text-error">{t("certificate.action.batch_delete.modal.title")}</span>,
      content: <span dangerouslySetInnerHTML={{ __html: t("certificate.action.batch_delete.modal.content", { count: records.length }) }} />,
      icon: (
        <span className="anticon" role="img">
          <IconTrash className="text-error" size="1em" />
        </span>
      ),
      okText: t("common.button.confirm"),
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          const resp = await removeCertificate(records);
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
      <div className="container">
        <PageHeader
          title={t("certificate.page.heading")}
          description={t("certificate.page.subheading")}
          extra={<Button icon={<IconReload size="1.25em" stroke="1.5" />} loading={loading} size="large" onClick={handleReloadClick} />}
        />
      </div>

      <div className="container">
        <div className="flex flex-wrap items-center gap-2 md:gap-4">
          <div className="hidden sm:block">
            <Segmented<CertificateListState>
              aria-label={t("certificate.props.validity.filter.label")}
              options={filterOptions.map(({ label, value }) => ({ label: <span className="text-sm">{label}</span>, value }))}
              size="large"
              value={filters.state}
              onChange={handleStateChange}
            />
          </div>
          <div className="w-full sm:hidden">
            <Select<CertificateListState>
              aria-label={t("certificate.props.validity.filter.label")}
              className="w-full"
              options={filterOptions}
              size="large"
              value={filters.state}
              onChange={handleStateChange}
            />
          </div>
          <div className="min-w-48 flex-1">
            <Input.Search
              classNames={{
                input: "!text-sm !placeholder:text-sm",
              }}
              allowClear
              defaultValue={filters.keyword}
              placeholder={t("certificate.action.search.input.placeholder")}
              size="large"
              onSearch={handleSearch}
            />
          </div>
        </div>

        {workflowScopeId && (
          <div className="mt-3">
            <Tag closable onClose={handleClearWorkflow}>
              {t("certificate.props.source.workflow_outputs")}
            </Tag>
          </div>
        )}

        <div className="relative mt-4">
          <Table<CertificateListItem>
            columns={tableColumns}
            dataSource={tableData}
            loading={loading}
            locale={{
              emptyText: loading ? (
                <Skeleton />
              ) : (
                <Empty
                  className="py-24"
                  title={loadError ? t("common.text.nodata_failed") : t(isFiltered ? "certificate.text.no_matches" : "certificate.text.nodata")}
                  description={loadError ? unwrapErrMsg(loadError) : !isFiltered ? t("certificate.text.nodata_description") : undefined}
                  icon={<IconCertificate size={24} />}
                  extra={
                    loadError ? (
                      <Button ghost icon={<IconReload size="1.25em" />} type="primary" onClick={handleReloadClick}>
                        {t("common.button.reload")}
                      </Button>
                    ) : !isFiltered ? (
                      <Button icon={<IconExternalLink size="1.25em" />} type="primary" onClick={() => navigate("/workflows")}>
                        {t("certificate.text.nodata_button")}
                      </Button>
                    ) : null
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
            scroll={{ x: "max(100%, 1080px)" }}
            onChange={(_, __, sorter) => {
              setSorter(Array.isArray(sorter) ? sorter[0] : sorter);
            }}
            onRow={(record) => ({
              onClick: () => {
                handleRecordDetailClick(record.id);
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

        <CertificateDetailDrawer {...detailDrawerProps} />
      </div>
    </div>
  );
};

export default CertificateList;
