import { createElement } from "react";

type HTMLFragmentTag = Exclude<
  keyof HTMLElementTagNameMap & keyof React.JSX.IntrinsicElements,
  "area" | "base" | "br" | "col" | "embed" | "hr" | "img" | "input" | "link" | "meta" | "param" | "source" | "textarea" | "track" | "wbr"
>;

export type HTMLFragmentProps<T extends HTMLFragmentTag = "div"> = {
  children: React.ReactNode;
} & (T extends "div" ? { as?: T } : { as: T }) &
  Omit<React.ComponentPropsWithRef<NoInfer<T>>, "as" | "children" | "dangerouslySetInnerHTML">;

/**
 * HTML 片段渲染组件。
 * 警告：请只渲染可信来源的 HTML 内容。
 * @param {HTMLFragmentProps} props
 * @returns
 */
const HTMLFragment = <T extends HTMLFragmentTag = "div">({ as, children, ...props }: HTMLFragmentProps<T>) => {
  if (children == null) return;

  const Component = as ?? "div";

  if (typeof children !== "string") {
    console.warn("[certimate] ui: `HTMLFragment` contains a non-string children.");
    return createElement(Component, props, children);
  }

  return createElement(Component, { ...props, dangerouslySetInnerHTML: { __html: children } });
};

export default HTMLFragment;
