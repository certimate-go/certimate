import { useTranslation } from "react-i18next";
import { Navigate, Outlet } from "react-router-dom";
import { Alert, Divider, Layout, Space } from "antd";

import { getAuthStore } from "@/api/collections/admin";
import AppDocument from "@/components/AppDocument";
import AppLocale from "@/components/AppLocale";
import AppTheme from "@/components/AppTheme";
import AppVersion from "@/components/AppVersion";
import Show from "@/components/Show";
import { useBrowserTheme } from "@/hooks";
import { SUPPORTED_CHROMIUM_MIN_VERSION, isBrowserHappy } from "@/utils/browser";

export const AuthBackdrop = () => {
  const { theme: browserTheme } = useBrowserTheme();

  const bgStyle = (() => {
    let svg = "";
    let mask = "";
    if (browserTheme === "dark") {
      svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="32" height="32" fill="none" stroke="rgb(202 78 13 / 0.12)"><path d="M0 .5H31.5V32"/></svg>`;
      mask = "white";
    } else {
      svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="32" height="32" fill="none" stroke="rgb(249 115 22 / 0.08)"><path d="M0 .5H31.5V32"/></svg>`;
      mask = "black";
    }

    return {
      backgroundImage: `url('data:image/svg+xml;base64,${btoa(svg)}')`,
      maskImage: `linear-gradient(to bottom right, transparent, ${mask}, transparent)`,
    } satisfies React.CSSProperties;
  })();

  return <div aria-hidden className="pointer-events-none fixed min-h-screen w-full" style={bgStyle}></div>;
};

export const AuthFooter = () => {
  return (
    <>
      <div className="block max-sm:hidden">
        <div className="flex items-center justify-center">
          <Space align="center" separator={<Divider orientation="vertical" />} size={4}>
            <AppLocale.LinkButton />
            <AppTheme.LinkButton />
            <AppDocument.LinkButton />
            <AppVersion.LinkButton />
          </Space>
        </div>
      </div>
      <div className="hidden max-sm:block">
        <div className="flex items-center justify-center">
          <Space align="center" separator={<Divider orientation="vertical" />} size={4}>
            <AppLocale.LinkButton />
            <AppTheme.LinkButton />
            <AppDocument.LinkButton />
          </Space>
        </div>
        <div className="mt-6 flex items-center justify-center">
          <Space align="center" separator={<Divider orientation="vertical" />} size={4}>
            <AppVersion.LinkButton />
          </Space>
        </div>
      </div>
    </>
  );
};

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

export default Object.assign(AuthLayout, {
  Backdrop: AuthBackdrop,
  Footer: AuthFooter,
});
