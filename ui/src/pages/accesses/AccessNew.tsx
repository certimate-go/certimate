import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useMount } from "ahooks";
import { Alert, App, Button, Flex, Form } from "antd";

import AccessForm, { type AccessFormProps, type AccessFormUsages } from "@/components/access/AccessForm";
import AccessTestResultPanel from "@/components/access/AccessTestResultPanel";
import useAccessConnectionTest from "@/components/access/useAccessConnectionTest";
import AccessProviderPicker, { type AccessProviderPickerInstance } from "@/components/provider/AccessProviderPicker";
import Show from "@/components/Show";
import { type AccessModel } from "@/domain/access";
import { ACCESS_USAGES } from "@/domain/provider";
import { useZustandShallowSelector } from "@/hooks";
import { useAccessesStore } from "@/stores/access";
import { unwrapErrMsg } from "@/utils/error";
import { applyTrimmedFormValues } from "@/utils/form";

const AccessNew = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const { t } = useTranslation();

  const { notification } = App.useApp();

  const { createAccess } = useAccessesStore(useZustandShallowSelector(["createAccess"]));

  const providerUsage = searchParams.get("usage") as AccessFormUsages;
  const providerFilter = AccessForm.useProviderFilterByUsage(providerUsage);

  const providerPickerRef = useRef<AccessProviderPickerInstance>(null);
  useMount(() => {
    setTimeout(() => {
      providerPickerRef.current?.inputRef?.focus();
    }, 1);
  });

  const [formInst] = Form.useForm();
  const [formPending, setFormPending] = useState(false);

  const fieldProvider = Form.useWatch<string>("provider", { form: formInst, preserve: true });

  const connTest = useAccessConnectionTest({
    enabled: providerUsage !== "notification",
    formInst,
    mode: "create",
    provider: fieldProvider,
  });

  const handleProviderPick = (value: string) => {
    formInst.setFieldValue("provider", value);
    connTest.notifyConnectionConfigChanged();
  };

  const handleFormChange: AccessFormProps["onFormValuesChange"] = (changedValues) => {
    if (changedValues && ("config" in changedValues || "provider" in changedValues)) {
      connTest.notifyConnectionConfigChanged();
    }
  };

  const handleSubmitClick = async () => {
    let formValues: AccessModel;

    setFormPending(true);
    try {
      applyTrimmedFormValues(formInst);
      formValues = await formInst.validateFields();
      formValues.reserve = providerUsage === "ca" ? "ca" : providerUsage === "notification" ? "notif" : void 0;
    } catch (err) {
      setFormPending(false);
      throw err;
    }

    try {
      await createAccess(formValues);

      navigate(`/accesses?usage=${providerUsage}`, { replace: true });
    } catch (err) {
      notification.error({ title: t("common.text.request_error"), description: unwrapErrMsg(err) });

      throw err;
    } finally {
      setFormPending(false);
    }
  };

  const handleCancelClick = () => {
    formInst.resetFields();
    connTest.reset();
  };

  return (
    <div className="px-6 py-4">
      <div className="container mb-4 flex flex-wrap gap-2 md:flex-nowrap md:gap-4">
        <div className="w-full flex-1 md:flex-auto">
          <h1 className="text-2xl/normal font-medium text-foreground/80">{t("access.new.heading")}</h1>
          <p className="text-sm text-foreground/70">{t("access.new.subheading")}</p>
        </div>
      </div>

      <div className="container">
        <Show when={!fieldProvider}>
          <Alert
            type="info"
            message={t("plugin.market.nudge")}
            action={
              <Button size="small" onClick={() => navigate("/plugins")}>
                {t("plugin.market.browse")}
              </Button>
            }
            closable
            className="mb-4"
          />
          <AccessProviderPicker
            ref={providerPickerRef}
            gap="large"
            placeholder={t("access.form.provider.search.placeholder")}
            showOptionTags={
              providerUsage == null ||
              (providerUsage === "dns-hosting" ? { ["builtin"]: true, [ACCESS_USAGES.DNS]: true, [ACCESS_USAGES.HOSTING]: true } : { ["builtin"]: true })
            }
            showSearch
            onFilter={providerFilter}
            onSelect={handleProviderPick}
          />
        </Show>

        <div style={{ display: fieldProvider ? "block" : "none" }}>
          <div className="md:max-w-160">
            <AccessForm form={formInst} disabled={formPending} mode="create" usage={providerUsage} onFormValuesChange={handleFormChange} />
          </div>
          <Flex gap="small">
            {connTest.supported ? (
              <Button disabled={formPending} loading={connTest.testing} onClick={connTest.run}>
                {t("access.action.test_conn.button")}
              </Button>
            ) : null}
            <Button type="primary" onClick={handleSubmitClick}>
              {t("common.button.submit")}
            </Button>
            <Button onClick={handleCancelClick}>{t("common.button.cancel")}</Button>
          </Flex>
          {connTest.result ? <AccessTestResultPanel className="mt-4" result={connTest.result} /> : null}
        </div>
      </div>
    </div>
  );
};

export default AccessNew;
