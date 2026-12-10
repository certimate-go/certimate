import { configResponsive, useResponsive } from "ahooks";

export type BrowserResponsiveType = "xs" | "sm" | "md" | "lg" | "xl" | "2xl" | "3xl";

export type UseBrowserResponsiveReturns = Record<BrowserResponsiveType, boolean>;

export const configBrowserResponsive = (config: Record<BrowserResponsiveType, number>) => {
  configResponsive(config);
};

/**
 * 获取并设置当前浏览器响应式状态。
 * @returns {UseBrowserResponsiveReturns}
 */
const useBrowserResponsive = (): UseBrowserResponsiveReturns => {
  const responsive = useResponsive();
  return responsive as UseBrowserResponsiveReturns;
};

export default useBrowserResponsive;
