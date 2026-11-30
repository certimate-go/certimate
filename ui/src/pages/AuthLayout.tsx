import { useTranslation } from "react-i18next";
import { Navigate, Outlet } from "react-router-dom";
import { Alert, Layout } from "antd";

import Show from "@/components/Show";
import { getAuthStore } from "@/repository/admin";
import { SUPPORTED_CHROMIUM_MIN_VERSION, isBrowserHappy } from "@/utils/browser";

const AuthLayout = () => {
  const { t } = useTranslation();

  const auth = getAuthStore();
  if (auth.isValid && auth.isSuperuser) {
    return <Navigate to="/" />;
  }

  return (
    <Layout className="h-screen">
      <Show when={!isBrowserHappy()}>
        <Alert banner closable showIcon title={t("common.text.happy_browser", { minver: SUPPORTED_CHROMIUM_MIN_VERSION })} type="warning" />
      </Show>

      <div className="relative">
        <Outlet />
      </div>
    </Layout>
  );
};

export default AuthLayout;
