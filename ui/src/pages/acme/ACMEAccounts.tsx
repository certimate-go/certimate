import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router-dom";
import {
  IconBrowserShare,
  IconCirclePlus,
  IconDots,
  IconDownload,
  IconEraser,
  IconMail,
  IconPlus,
  IconRefresh,
  IconReload,
  IconRobot,
  IconTrash,
} from "@tabler/icons-react";
import { useRequest } from "ahooks";
import { App, Button, Dropdown, Form, Input, Modal, Pagination, Select, Skeleton, Typography } from "antd";
import { createSchemaFieldRule } from "antd-zod";
import dayjs from "dayjs";
import { saveAs } from "file-saver";
import { ClientResponseError } from "pocketbase";
import { z } from "zod";

import { create as createACMEAccount, exportKey, rotateKey } from "@/api/acmeaccounts";
import { get as getACMEAccount, list as listACMEAccounts, remove as removeACMEAccount } from "@/api/collections/acmeaccount";
import ACMEAccountDetailDrawer from "@/components/acme/ACMEAccountDetailDrawer";
import DataList, { type DataListRowSelection } from "@/components/DataList";
import Empty from "@/components/Empty";
import PageHeader from "@/components/PageHeader";
import Show from "@/components/Show";
import SortButton, { type SortDirectionType, decodeSorter, encodeSorter } from "@/components/SortButton";
import { type ACMEAccountModel, type ACMEAccountView } from "@/domain/acmeaccount";
import { CA_PROVIDERS, caProvidersMap } from "@/domain/provider";
import { useAntdForm, usePaginationParams } from "@/hooks";
import { unwrapErrMsg } from "@/utils/error";
import { matchSearchOption } from "@/utils/search";

const ACMEAccounts = () => {
  const [searchParams, setSearchParams] = useSearchParams();

  const { t } = useTranslation();

  const { message, modal, notification } = App.useApp();

  const [filters, setFilters] = useState<Record<string, unknown>>(() => {
    return {
      keyword: searchParams.get("keyword"),
      ca: searchParams.get("ca"),
    };
  });
  const [sorters, setSorters] = useState<{ field: string; direction: SortDirectionType }>(() => {
    const sorter = decodeSorter(searchParams.get("sortBy"));
    return { field: sorter.value || "created", direction: sorter.direction || "desc" };
  });
  const [keyword, setKeyword] = useState<string>(() => filters["keyword"] as string);
  const { page, pageSize, setPage, setPageSize } = usePaginationParams({ syncUrl: true });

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
        setSearchParams((prev) => {
          if (filters["keyword"]) {
            prev.set("keyword", filters["keyword"] as string);
          } else {
            prev.delete("keyword");
          }

          if (filters["ca"]) {
            prev.set("ca", filters["ca"] as string);
          } else {
            prev.delete("ca");
          }

          prev.set("page", page.toString());
          prev.set("perPage", pageSize.toString());
          prev.set("sortBy", encodeSorter(sorters.field, sorters.direction) || "");

          return prev;
        });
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

  const [listData, setListData] = useState<ACMEAccountModel[]>([]);
  const [listTotal, setListTotal] = useState<number>(0);
  const [listSelectedRowKeys, setListSelectedRowKeys] = useState<string[]>([]);
  const listRowSelection: DataListRowSelection = {
    selectedRowKeys: listSelectedRowKeys,
    onChange: (selectedRowKeys) => {
      setListSelectedRowKeys(selectedRowKeys as string[]);
    },
  };

  const handleSearch = (value?: string) => {
    setFilters((prev) => ({ ...prev, keyword: value?.trim() }));
    setPage(1);
  };

  const handleFilterCAChange = (value?: string) => {
    setFilters((prev) => ({ ...prev, ca: value }));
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

  const handleReloadClick = () => {
    if (loading) return;

    refreshData();
  };

  const handlePaginationChange = (nextPage: number, nextPageSize: number) => {
    setPage(nextPage);
    setPageSize(nextPageSize);
  };

  const { drawerProps: detailDrawerProps, ...detailDrawer } = ACMEAccountDetailDrawer.useDrawer();

  const handleRecordDetailClick = async (account: ACMEAccountModel) => {
    const drawer = detailDrawer.open({ data: account, loading: true });
    getACMEAccount(account.id).then((data) => {
      drawer.safeUpdate({ data, loading: false });
    });
  };

  const handleRecordDeleteClick = async (account: ACMEAccountModel) => {
    modal.confirm({
      title: <span className="text-error">{t("acme.accounts.actions.delete.modal.title", { name: account.email })}</span>,
      content: <span dangerouslySetInnerHTML={{ __html: t("acme.accounts.actions.delete.modal.content") }} />,
      icon: (
        <span className="anticon" role="img">
          <IconTrash className="text-error" size="1em" />
        </span>
      ),
      okText: t("common.button.confirm"),
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          const resp = await removeACMEAccount(account);
          if (resp) {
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
    const records = listData.filter((item) => listSelectedRowKeys.includes(item.id));
    if (records.length === 0) {
      return;
    }

    modal.confirm({
      title: <span className="text-error">{t("acme.accounts.actions.batch_delete.modal.title")}</span>,
      content: <span dangerouslySetInnerHTML={{ __html: t("acme.accounts.actions.batch_delete.modal.content", { count: records.length }) }} />,
      icon: (
        <span className="anticon" role="img">
          <IconTrash className="text-error" size="1em" />
        </span>
      ),
      okText: t("common.button.confirm"),
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          const resp = await removeACMEAccount(records);
          if (resp) {
            setListData((prev) => prev.filter((precord) => !records.some((record) => record.id === precord.id)));
            setListTotal((prev) => prev - records.length);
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

  // #region TODO: refactor
  const [importOpen, setImportOpen] = useState(false);
  const [exportPem, setExportPem] = useState<{ id: string; pem: string } | null>(null);

  const importSchema = z
    .object({
      privateKey: z.string().min(1, t("common.errmsg.form_invalid")),
      ca: z.string().min(1, t("common.errmsg.form_invalid")),
      acmeDirUrl: z.string().optional(),
      email: z.union([z.string().email(), z.literal("")]).optional(),
    })
    .superRefine((val, ctx) => {
      if (val.ca === CA_PROVIDERS.ACMECA && !val.acmeDirUrl?.trim()) {
        ctx.addIssue({ code: "custom", message: t("common.errmsg.form_invalid"), path: ["acmeDirUrl"] });
      }
    });
  const importRule = createSchemaFieldRule(importSchema);
  const {
    form: importForm,
    formPending: importPending,
    formProps: importFormProps,
  } = useAntdForm<z.infer<typeof importSchema>>({
    onSubmit: async (values) => {
      try {
        await createACMEAccount({
          privateKey: values.privateKey,
          ca: values.ca,
          acmeDirUrl: values.acmeDirUrl || undefined,
          email: values.email || undefined,
        });
        message.success(t("common.text.operation_succeeded"));
        setImportOpen(false);
        importForm.resetFields();
        setPage(1);
        refreshData();
      } catch (err) {
        notification.error({ title: t("common.text.request_error"), description: unwrapErrMsg(err) });
      }
    },
  });

  const caWatch = Form.useWatch("ca", importForm);

  const handleExport = (record: ACMEAccountView) => {
    modal.confirm({
      title: t("acme.accounts.export.confirm.title"),
      content: t("acme.accounts.export.confirm.content"),
      okText: t("common.button.confirm"),
      cancelText: t("common.button.cancel"),
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          const res = await exportKey(record.id);
          setExportPem({ id: record.id, pem: res.data.privateKey });
        } catch (err) {
          notification.error({ title: t("common.text.request_error"), description: unwrapErrMsg(err) });
        }
      },
    });
  };

  const handleRotate = (record: ACMEAccountView) => {
    modal.confirm({
      title: t("acme.accounts.rotate.confirm.title"),
      content: t("acme.accounts.rotate.confirm.content"),
      okText: t("common.button.confirm"),
      cancelText: t("common.button.cancel"),
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          await rotateKey(record.id);
          message.success(t("common.text.operation_succeeded"));
          refreshData();
        } catch (err) {
          notification.error({ title: t("common.text.request_error"), description: unwrapErrMsg(err) });
        }
      },
    });
  };
  // #endregion

  return (
    <div className="px-6 py-4">
      <div className="container">
        <PageHeader
          title={t("acme.accounts.heading")}
          description={t("acme.accounts.subheading")}
          extra={<Button icon={<IconReload size="1.25em" stroke="1.5" />} loading={loading} size="large" onClick={handleReloadClick} />}
          action={
            <Button className="flex-1 sm:flex-none" icon={<IconPlus size="1.25em" />} size="large" type="primary" onClick={() => setImportOpen(true)}>
              <span className="text-sm">{t("acme.accounts.actions.create.button")}</span>
            </Button>
          }
        />
      </div>

      <div className="container">
        <div className="flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex-1">
            <Input.Search
              classNames={{
                input: "!text-sm !placeholder:text-sm",
              }}
              allowClear
              placeholder={t("acme.accounts.actions.search.input.placeholder")}
              size="large"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              onSearch={handleSearch}
            />
          </div>
          <div>
            <Select
              className="w-[160px] md:w-[200px]"
              classNames={{
                input: "!text-sm !placeholder:text-sm",
              }}
              allowClear
              defaultValue={filters["ca"] as string}
              options={Array.from(caProvidersMap.values()).map((p) => ({
                value: p.type,
                label: t(p.name),
              }))}
              placeholder={t("acme.accounts.actions.search.filter.ca.placeholder")}
              size="large"
              showSearch={{
                filterOption: (inputValue, option) => matchSearchOption(inputValue, option!),
                optionFilterProp: "label",
              }}
              onChange={handleFilterCAChange}
            />
          </div>
        </div>

        <div className="relative mt-4">
          <DataList<ACMEAccountView>
            styles={{ header: { paddingTop: "0.75rem", paddingBottom: "0.75rem" } }}
            rowKey="id"
            items={listData}
            empty={
              loading ? (
                <div className="px-4 py-8">
                  <Skeleton />
                </div>
              ) : (
                <Empty
                  className="py-24"
                  title={loadError ? t("common.text.nodata_failed") : t("acme.accounts.text.nodata")}
                  description={loadError ? unwrapErrMsg(loadError) : t("acme.accounts.text.nodata_description")}
                  icon={<IconRobot size={24} />}
                  extra={
                    loadError ? (
                      <Button className="text-foreground/70" icon={<IconReload size="1.25em" />} onClick={handleReloadClick}>
                        {t("common.button.reload")}
                      </Button>
                    ) : (
                      <div className="flex justify-center gap-2">
                        {Object.keys(filters).some((key) => !!filters[key]) && (
                          <Button className="text-foreground/70" icon={<IconEraser size="1.25em" />} onClick={handleFilterReset}>
                            {t("common.button.reset_filters")}
                          </Button>
                        )}
                        <Button ghost icon={<IconCirclePlus size="1.25em" />} type="primary" onClick={() => setImportOpen(true)}>
                          {t("acme.accounts.actions.create.button")}
                        </Button>
                      </div>
                    )
                  }
                />
              )
            }
            header={{
              extra: (
                <Show>
                  <Show.Case when={listSelectedRowKeys.length > 0}>
                    <Button danger icon={<IconTrash size="1.25em" />} iconPlacement="start" type="text" onClick={handleBatchDeleteClick}>
                      {t("common.button.delete")}
                    </Button>
                  </Show.Case>
                  <Show.Default>
                    <SortButton
                      className="text-foreground/70"
                      options={[
                        { value: "created", label: t("acme.accounts.props.created_at") },
                        { value: "updated", label: t("acme.accounts.props.updated_at") },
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
                showAction={listSelectedRowKeys.length === 0}
                onViewClick={() => handleRecordDetailClick(item)}
                onExportClick={() => handleExport(item)}
                onRotateClick={() => handleRotate(item)}
                onDeleteClick={() => handleRecordDeleteClick(item)}
              />
            )}
            rowSelection={listRowSelection}
            showHeader
          />

          <Pagination
            className="mt-4 justify-end"
            current={page}
            pageSize={pageSize}
            total={listTotal}
            showSizeChanger
            onChange={handlePaginationChange}
            onShowSizeChange={handlePaginationChange}
          />
        </div>
      </div>

      <Modal
        title={t("acme.accounts.import.modal.title")}
        open={importOpen}
        onCancel={() => {
          setImportOpen(false);
          importForm.resetFields();
        }}
        onOk={() => importForm.submit()}
        confirmLoading={importPending}
        destroyOnHidden
        width={640}
      >
        <Form {...importFormProps} form={importForm} layout="vertical" className="mt-4">
          <Form.Item name="ca" label={t("acme.accounts.import.form.ca")} rules={[importRule]}>
            <Select
              options={Array.from(caProvidersMap.values()).map((p) => ({
                value: p.type,
                label: t(p.name),
              }))}
              showSearch={{
                filterOption: (inputValue, option) => matchSearchOption(inputValue, option!),
                optionFilterProp: "label",
              }}
              placeholder={t("acme.accounts.import.form.ca_placeholder")}
            />
          </Form.Item>
          <Show when={caWatch === CA_PROVIDERS.ACMECA}>
            <Form.Item name="acmeDirUrl" label={t("acme.accounts.import.form.directory")} rules={[importRule]}>
              <Input placeholder={t("acme.accounts.import.form.directory_placeholder")} />
            </Form.Item>
          </Show>
          <Form.Item
            name="privateKey"
            label={t("acme.accounts.import.form.private_key")}
            rules={[importRule]}
            extra={t("acme.accounts.import.form.private_key_extra")}
          >
            <Input.TextArea autoSize={{ minRows: 6, maxRows: 12 }} placeholder={t("acme.accounts.import.form.private_key_placeholder")} />
          </Form.Item>
          <Form.Item name="email" label={t("acme.accounts.import.form.email")} rules={[importRule]} extra={t("acme.accounts.import.form.email_extra")}>
            <Input placeholder={t("acme.accounts.import.form.email_placeholder")} />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title={t("acme.accounts.export.modal.title")}
        open={!!exportPem}
        onCancel={() => setExportPem(null)}
        footer={[
          <Button
            key="copy"
            onClick={async () => {
              if (!exportPem) return;
              await navigator.clipboard.writeText(exportPem.pem);
              message.success(t("common.text.copied"));
            }}
          >
            {t("common.button.copy")}
          </Button>,
          <Button
            key="download"
            type="primary"
            onClick={() => {
              if (!exportPem) return;
              const blob = new Blob([exportPem.pem], { type: "application/x-pem-file" });
              saveAs(blob, `acme-account-${exportPem.id}.pem`);
            }}
          >
            {t("common.button.download")}
          </Button>,
        ]}
        width={640}
      >
        <Typography.Paragraph type="secondary">{t("acme.accounts.export.modal.tips")}</Typography.Paragraph>
        <Input.TextArea value={exportPem?.pem ?? ""} readOnly autoSize={{ minRows: 8, maxRows: 16 }} />
      </Modal>

      <ACMEAccountDetailDrawer {...detailDrawerProps} />
    </div>
  );
};

const ACMEAccountListItem = ({
  item,
  showAction,
  onViewClick,
  onExportClick,
  onRotateClick,
  onDeleteClick,
}: {
  item: ACMEAccountModel;
  index: number;
  showAction: boolean;
  onViewClick: () => void;
  onExportClick: () => void;
  onRotateClick: () => void;
  onDeleteClick: () => void;
}) => {
  const { t } = useTranslation();

  const provider = caProvidersMap.get(item.ca);
  return (
    <div className="flex gap-2 overflow-hidden sm:gap-4">
      <div className="flex flex-1 cursor-pointer flex-wrap items-center gap-2 overflow-hidden sm:gap-x-4" onClick={onViewClick}>
        <div className="flex w-full flex-auto items-center gap-2 sm:w-auto sm:flex-1">
          <img className="size-4" src={provider?.icon} />
          <div className="flex-1 truncate">{provider ? t(provider.name) : item.ca}</div>
        </div>
        <div className="flex w-full flex-auto items-center gap-2 sm:w-auto sm:flex-1">
          <IconMail className="size-4" stroke="1.25" />
          <div className="flex-1 truncate">{item.email}</div>
        </div>
        <div className="flex w-full items-center gap-2">
          <div className="size-4"></div>
          <div className="text-xs text-foreground/70">
            {t("acme.accounts.props.updated_at.value", { datetime: dayjs(item.updated).format("YYYY-MM-DD HH:mm:ss") })}
          </div>
        </div>
      </div>
      <div>
        {showAction && (
          <Dropdown
            menu={{
              items: [
                {
                  key: "view",
                  label: t("acme.accounts.actions.view.menu"),
                  icon: (
                    <span className="anticon scale-125">
                      <IconBrowserShare size="1em" />
                    </span>
                  ),
                  onClick: onViewClick,
                },
                {
                  key: "export",
                  label: t("acme.accounts.actions.export.menu"),
                  icon: (
                    <span className="anticon scale-125">
                      <IconDownload size="1em" />
                    </span>
                  ),
                  onClick: onExportClick,
                },
                {
                  key: "rotate",
                  label: <span className="text-warning">{t("acme.accounts.actions.rotate.menu")}</span>,
                  icon: (
                    <span className="anticon scale-125 text-warning">
                      <IconRefresh size="1em" />
                    </span>
                  ),
                  onClick: onRotateClick,
                },
                {
                  type: "divider",
                },
                {
                  key: "delete",
                  label: t("acme.accounts.actions.delete.menu"),
                  danger: true,
                  icon: (
                    <span className="anticon scale-125">
                      <IconTrash size="1em" />
                    </span>
                  ),
                  onClick: onDeleteClick,
                },
              ],
            }}
            mouseEnterDelay={0.5}
            trigger={["click", "hover"]}
          >
            <Button icon={<IconDots size="1.25em" />} type="text" />
          </Dropdown>
        )}
      </div>
    </div>
  );
};

export default ACMEAccounts;
