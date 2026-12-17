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
import { useMount } from "ahooks";
import { App, ConfigProvider, Empty, type ThemeConfig, theme } from "antd";

import { useBrowserTheme } from "@/hooks";
import { type BrowserResponsiveType, configBrowserResponsive } from "@/hooks/useBrowserResponsive";
import { type BrowserThemeType } from "@/hooks/useBrowserTheme";
import { useAntdLocale, useDayjsLocale, useZodLocale } from "@/i18n";
import { router } from "@/routers";

type AntdThemeType = BrowserThemeType;
type AntdThemeConfigs = ThemeConfig;
type AntdThemeColors = {
  background: string;
  foreground: string;
  foregroundMuted: string;
  primary: string;
  info: string;
  success: string;
  warning: string;
  error: string;
};
type AntdResponsiveType = BrowserResponsiveType;

const antdThemesMap: Record<AntdThemeType, AntdThemeConfigs> = {
  ["light"]: { algorithm: theme.defaultAlgorithm },
  ["dark"]: { algorithm: theme.darkAlgorithm },
};

const antdColorsMap: Record<AntdThemeType, AntdThemeColors> = {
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

const antdResponsiveMap: Record<AntdResponsiveType, number> = {
  ["xs"]: 30 * 16, // 480
  ["sm"]: 40 * 16, // 640
  ["md"]: 48 * 16, // 768
  ["lg"]: 64 * 16, // 1024
  ["xl"]: 80 * 16, // 1280
  ["2xl"]: 96 * 16, // 1536
  ["3xl"]: 120 * 16, // 1920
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

  useMount(() => {
    configBrowserResponsive({
      ["xs"]: antdResponsiveMap.xs,
      ["sm"]: antdResponsiveMap.sm,
      ["md"]: antdResponsiveMap.md,
      ["lg"]: antdResponsiveMap.lg,
      ["xl"]: antdResponsiveMap.xl,
      ["2xl"]: antdResponsiveMap["2xl"],
      ["3xl"]: antdResponsiveMap["3xl"],
    });
  });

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

          /* @see https://tailwindcss.com/docs/responsive-design#overview */
          screenXS: antdResponsiveMap.xs,
          screenXSMin: antdResponsiveMap.xs,
          screenXSMax: antdResponsiveMap.sm - 1,
          screenSM: antdResponsiveMap.sm,
          screenSMMin: antdResponsiveMap.sm,
          screenSMMax: antdResponsiveMap.md - 1,
          screenMD: antdResponsiveMap.md,
          screenMDMin: antdResponsiveMap.md,
          screenMDMax: antdResponsiveMap.lg - 1,
          screenLG: antdResponsiveMap.lg,
          screenLGMin: antdResponsiveMap.lg,
          screenLGMax: antdResponsiveMap.xl - 1,
          screenXL: antdResponsiveMap.xl,
          screenXLMin: antdResponsiveMap.xl,
          screenXLMax: antdResponsiveMap["2xl"] - 1,
          screenXXL: antdResponsiveMap["2xl"],
          screenXXLMin: antdResponsiveMap["2xl"],
          screenXXLMax: antdResponsiveMap["3xl"] - 1,
          screenXXXL: antdResponsiveMap["3xl"],
          screenXXXLMin: antdResponsiveMap["3xl"],

          red: antdColorsMap[browserTheme].error,
          green: antdColorsMap[browserTheme].success,
          yellow: antdColorsMap[browserTheme].warning,
          blue: antdColorsMap[browserTheme].info,
          borderRadius: 12,
          fontSize: 14,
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
          Segmented: {
            ...antdTheme?.components?.Segmented,
            trackBg: browserTheme === "dark" ? "#141414" : antdTheme?.components?.Segmented?.trackBg,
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
