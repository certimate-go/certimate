import "reflect-metadata";
import { useEffect, useState } from "react";
import { RouterProvider } from "react-router-dom";
import {
  IconCheck,
  IconChevronDown,
  IconChevronRight,
  IconCircleCheckFilled,
  IconCircleXFilled,
  IconExclamationCircleFilled,
  IconEye,
  IconEyeOff,
  IconInfoCircleFilled,
  IconSearch,
  IconX,
} from "@tabler/icons-react";
import { App, ConfigProvider, Empty, type ThemeConfig, theme } from "antd";

import { useBrowserTheme } from "@/hooks";
import { useAntdLocale, useDayjsLocale, useZodLocale } from "@/i18n";
import { router } from "@/routers";

type ThemeType = "light" | "dark";
type ThemeConfigs = ThemeConfig;
type ThemeColors = {
  background: string;
  foreground: string;
  foregroundMuted: string;
  primary: string;
  info: string;
  success: string;
  warning: string;
  error: string;
};

const antdThemesMap: Record<ThemeType, ThemeConfigs> = {
  ["light"]: { algorithm: theme.defaultAlgorithm },
  ["dark"]: { algorithm: theme.darkAlgorithm },
};

const antdColorsMap: Record<ThemeType, ThemeColors> = {
  ["light"]: {
    background: "#f9f9f9",
    foreground: "#000000eb",
    foregroundMuted: "#00000085",
    primary: "#ea580c",
    info: "#2563eb",
    success: "#059669",
    warning: "#d97706",
    error: "#dc2626",
  },
  ["dark"]: {
    background: "#0d0d0d",
    foreground: "#fffffff2",
    foregroundMuted: "#ffffff85",
    primary: "#f97316",
    info: "#60a5fa",
    success: "#34d399",
    warning: "#fbbf24",
    error: "#f04848",
  },
};

const RootApp = () => {
  const { theme: browserTheme } = useBrowserTheme();

  const [antdTheme, setAntdTheme] = useState(antdThemesMap[browserTheme]);
  const antdLocale = useAntdLocale();
  useDayjsLocale();
  useZodLocale();

  useEffect(() => {
    setAntdTheme(antdThemesMap[browserTheme]);

    const root = window.document.documentElement;
    root.classList.remove("light", "dark");
    root.classList.add(browserTheme);
  }, [browserTheme]);

  return (
    <ConfigProvider
      locale={antdLocale}
      theme={{
        ...antdTheme,
        token: {
          /* @see global.css, YOU MUST MODIFY BOTH DEFINITIONS AT THE SAME TIME! */
          colorBgBase: antdColorsMap[browserTheme].background,
          colorTextBase: antdColorsMap[browserTheme].foreground,
          colorTextSecondary: antdColorsMap[browserTheme].foregroundMuted,
          colorTextDescription: antdColorsMap[browserTheme].foregroundMuted,
          colorPrimary: antdColorsMap[browserTheme].primary,
          colorLink: antdColorsMap[browserTheme].primary,
          colorInfo: antdColorsMap[browserTheme].info,
          colorSuccess: antdColorsMap[browserTheme].success,
          colorWarning: antdColorsMap[browserTheme].warning,
          colorError: antdColorsMap[browserTheme].error,
          borderRadius: 12,
          fontSize: 14,

          /* @see https://tailwindcss.com/docs/responsive-design#overview */
          screenXS: 30 * 16,
          screenXSMin: 30 * 16,
          screenXSMax: 40 * 16 - 1,
          screenSM: 40 * 16,
          screenSMMin: 40 * 16,
          screenSMMax: 48 * 16 - 1,
          screenMD: 48 * 16,
          screenMDMin: 48 * 16,
          screenMDMax: 64 * 16 - 1,
          screenLG: 64 * 16,
          screenLGMin: 64 * 16,
          screenLGMax: 80 * 16 - 1,
          screenXL: 80 * 16,
          screenXLMin: 80 * 16,
          screenXLMax: 96 * 16 - 1,
          screenXXL: 96 * 16,
          screenXXLMin: 96 * 16,
          padding: 16,
          paddingXS: 8,
          paddingXXS: 6,
        },
        components: {
          Layout: {
            ...antdTheme?.components?.Layout,
            bodyBg: "transparent",
            headerBg: "transparent",
            siderBg: "transparent",
          },
          Dropdown: {
            ...antdTheme?.components?.Dropdown,
            paddingBlock: 9,
          },
          Form: {
            ...antdTheme?.components?.Form,
            itemMarginBottom: 28,
          },
        },
      }}
      alert={{
        closeIcon: <IconX size="1.25em" />,
        errorIcon: <IconCircleXFilled size="1em" />,
        infoIcon: <IconInfoCircleFilled size="1em" />,
        successIcon: <IconCircleCheckFilled size="1em" />,
        warningIcon: <IconExclamationCircleFilled size="1em" />,
      }}
      collapse={{
        expandIcon: (panelProps) => {
          if (panelProps.showArrow != void 0 && !panelProps.showArrow) return void 0;
          return panelProps.isActive ? <IconChevronDown size="1.25em" /> : <IconChevronRight size="1.25em" />;
        },
      }}
      drawer={{
        styles: {
          footer: {
            paddingLeft: "1.5rem",
            paddingRight: "1.5rem",
          },
        },
        closeIcon: <IconX size="1.25em" />,
        closable: {
          placement: "end",
        },
      }}
      empty={{
        image: Empty.PRESENTED_IMAGE_SIMPLE,
      }}
      inputPassword={{
        iconRender: (visible) => {
          return visible ? <IconEye size="1.25em" /> : <IconEyeOff size="1.25em" />;
        },
      }}
      inputSearch={{
        searchIcon: <IconSearch size="1.25em" />,
      }}
      modal={{
        closeIcon: <IconX size="1.25em" />,
      }}
      notification={{
        closeIcon: <IconX size="1.25em" />,
      }}
      select={{
        menuItemSelectedIcon: <IconCheck size="1.25em" />,
        removeIcon: <IconX size="1.25em" />,
      }}
    >
      <App>
        <RouterProvider router={router} />
      </App>
    </ConfigProvider>
  );
};

export default RootApp;
