import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { IconDownload, IconPlus, IconRefresh, IconReload } from "@tabler/icons-react";
import { useRequest } from "ahooks";
import { App, Button, Empty, Form, Input, Modal, Select, Space, Table, type TableProps, Typography } from "antd";
import { createSchemaFieldRule } from "antd-zod";
import dayjs from "dayjs";
import { saveAs } from "file-saver";
import { z } from "zod";

import { exportAccount, importAccount, list as listAcmeAccounts, rotateAccount } from "@/api/acmeAccounts";
import Show from "@/components/Show";
import { type ACMEAccountView } from "@/domain/acmeAccount";
import { CA_PROVIDERS, caProvidersMap } from "@/domain/provider";
import { useAntdForm, useAppSettings } from "@/hooks";
import { unwrapErrMsg } from "@/utils/error";

const ACMEAccounts = () => {
  const { t } = useTranslation();
  const { message, modal, notification } = App.useApp();
  const { appSettings: globalAppSettings } = useAppSettings();

  const [caFilter, setCaFilter] = useState<string | undefined>();
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(() => globalAppSettings.defaultPerPage ?? 15);

  const {
    data: listData,
    loading,
    refresh,
  } = useRequest(
    async () => {
      const res = await listAcmeAccounts({
        page,
        perPage: pageSize,
        ca: caFilter || undefined,
      });
      return {
        items: res.data?.items ?? [],
        totalItems: res.data?.totalItems ?? 0,
      };
    },
    {
      refreshDeps: [page, pageSize, caFilter],
      onError: (err) => {
        notification.error({ title: t("common.text.request_error"), description: unwrapErrMsg(err) });
      },
    }
  );

  const tableData = listData?.items ?? [];
  const tableTotal = listData?.totalItems ?? 0;

  const [importOpen, setImportOpen] = useState(false);
  const [exportPem, setExportPem] = useState<{ id: string; pem: string } | null>(null);

  const caOptions = useMemo(() => {
    return Array.from(caProvidersMap.values()).map((p) => ({
      value: p.type,
      label: t(p.name),
    }));
  }, [t]);

  const importSchema = z
    .object({
      privateKeyPem: z.string().min(1, t("common.errmsg.form_invalid")),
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
        await importAccount({
          privateKeyPem: values.privateKeyPem,
          ca: values.ca,
          acmeDirUrl: values.acmeDirUrl || undefined,
          email: values.email || undefined,
        });
        message.success(t("common.text.operation_succeeded"));
        setImportOpen(false);
        importForm.resetFields();
        setPage(1);
        refresh();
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
          const res = await exportAccount(record.id);
          setExportPem({ id: record.id, pem: res.data.privateKeyPem });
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
          await rotateAccount(record.id);
          message.success(t("common.text.operation_succeeded"));
          refresh();
        } catch (err) {
          notification.error({ title: t("common.text.request_error"), description: unwrapErrMsg(err) });
        }
      },
    });
  };

  const handlePaginationChange = (nextPage: number, nextPageSize: number) => {
    setPage(nextPage);
    setPageSize(nextPageSize);
  };

  const handleCaFilterChange = (value: string | undefined) => {
    setCaFilter(value);
    setPage(1);
  };

  const providerLabel = (ca: string) => {
    const p = caProvidersMap.get(ca);
    return p ? t(p.name) : ca;
  };

  const columns: TableProps<ACMEAccountView>["columns"] = [
    {
      key: "ca",
      title: t("acme.accounts.table.ca"),
      dataIndex: "ca",
      width: 180,
      ellipsis: true,
      render: (v: string) => providerLabel(v),
    },
    {
      key: "email",
      title: t("acme.accounts.table.email"),
      dataIndex: "email",
      ellipsis: true,
    },
    {
      key: "acmeAcctUrl",
      title: t("acme.accounts.table.account_uri"),
      dataIndex: "acmeAcctUrl",
      ellipsis: true,
      render: (v: string) => (
        <Typography.Text copyable={{ text: v }} ellipsis className="max-w-full">
          {v}
        </Typography.Text>
      ),
    },
    {
      key: "acmeDirUrl",
      title: t("acme.accounts.table.directory"),
      dataIndex: "acmeDirUrl",
      ellipsis: true,
      responsive: ["lg"],
    },
    {
      key: "created",
      title: t("acme.accounts.table.created"),
      dataIndex: "created",
      width: 160,
      responsive: ["xl"],
      render: (v: string) => (v ? dayjs(v).format("YYYY-MM-DD HH:mm") : "-"),
    },
    {
      key: "$action",
      title: t("acme.accounts.table.actions"),
      width: 200,
      align: "end",
      fixed: "right",
      render: (_, record) => (
        <Space size="small">
          <Button type="link" size="small" icon={<IconDownload size="1em" />} onClick={() => handleExport(record)}>
            {t("acme.accounts.action.export")}
          </Button>
          <Button type="link" size="small" danger icon={<IconRefresh size="1em" />} onClick={() => handleRotate(record)}>
            {t("acme.accounts.action.rotate")}
          </Button>
        </Space>
      ),
    },
  ];

  return (
    <div className="px-6 py-4">
      <div className="container mb-4 flex flex-wrap gap-2 md:flex-nowrap md:gap-4">
        <div className="w-full flex-1 md:flex-auto">
          <h1 className="text-2xl/normal font-medium text-foreground/80">{t("acme.accounts.heading")}</h1>
          <p className="text-sm text-foreground/70">{t("acme.accounts.subheading")}</p>
        </div>
        <div className="flex w-full justify-start gap-2 md:w-auto md:flex-1 md:justify-end">
          <Button icon={<IconReload size="1.25em" stroke="1.5" />} loading={loading} size="large" onClick={() => refresh()}></Button>
          <Button icon={<IconPlus size="1.25em" />} size="large" type="primary" onClick={() => setImportOpen(true)}>
            <span className="text-sm">{t("acme.accounts.action.import.button")}</span>
          </Button>
        </div>
      </div>

      <div className="container">
        <div className="flex items-center justify-between gap-2 md:gap-4">
          <div>
            <Select
              className="min-w-48"
              classNames={{
                input: "!text-sm !placeholder:text-sm",
              }}
              allowClear
              options={caOptions}
              placeholder={t("acme.accounts.filter.ca_placeholder")}
              optionFilterProp="label"
              value={caFilter}
              size="large"
              onChange={handleCaFilterChange}
            />
          </div>
        </div>

        <div className="relative mt-4">
          <Table
            rowKey="id"
            loading={loading}
            columns={columns}
            dataSource={tableData}
            scroll={{ x: "max(100%, 960px)" }}
            locale={{
              emptyText: <Empty description={!loading ? t("acme.accounts.empty") : " "} image={Empty.PRESENTED_IMAGE_SIMPLE} />,
            }}
            pagination={{
              current: page,
              pageSize: pageSize,
              total: tableTotal,
              showSizeChanger: true,
              onChange: handlePaginationChange,
              onShowSizeChange: handlePaginationChange,
            }}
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
            <Select options={caOptions} showSearch optionFilterProp="label" placeholder={t("acme.accounts.import.form.ca_placeholder")} />
          </Form.Item>
          <Show when={caWatch === CA_PROVIDERS.ACMECA}>
            <Form.Item name="acmeDirUrl" label={t("acme.accounts.import.form.directory")} rules={[importRule]}>
              <Input placeholder={t("acme.accounts.import.form.directory_placeholder")} />
            </Form.Item>
          </Show>
          <Form.Item
            name="privateKeyPem"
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
    </div>
  );
};

export default ACMEAccounts;
