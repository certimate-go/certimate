import { useTheme } from "ahooks";
import { type ThemeModeType, type ThemeType } from "ahooks/lib/useTheme";

export type BrowserThemeType = ThemeType;
export type BrowserThemeModeType = ThemeModeType;

const LOCAL_STORAGE_KEY = "certimate-ui-theme";
if (!localStorage.getItem(LOCAL_STORAGE_KEY)) {
  localStorage.setItem(LOCAL_STORAGE_KEY, "system" satisfies BrowserThemeModeType);
}

export type UseBrowserThemeReturns = ReturnType<typeof useTheme>;

/**
 * 获取并设置当前浏览器系统主题。
 * @returns {UseBrowserThemeReturns}
 */
const useBrowserTheme = (): UseBrowserThemeReturns => {
  return useTheme({ localStorageKey: LOCAL_STORAGE_KEY });
};

export default useBrowserTheme;
