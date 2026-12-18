import { Children as ReactChildren, isValidElement } from "react";

type Whenable = boolean | (() => boolean);
const whenify = (value: Whenable) => (typeof value === "function" ? !!value() : !!value);

export type ShowProps =
  | {
      children: React.ReactNode;
    }
  | {
      children: React.ReactNode;
      fallback?: React.ReactNode;
      when: Whenable;
    };

/**
 * 条件渲染组件。
 * @param {ShowProps} props
 * @returns
 *
 * @example
 * ```js
 * // 使用示例之一：
 * <Show when={condition} fallback={<div>Display when condition is false.</div>}>
 *   <div>Display when condition is true.</div>
 * </Show>
 *
 * // 使用示例之二：
 * <Show>
 *   <Show.Case when={foo}>
 *     If foo is true.
 *   </Show.Case>
 *   <Show.Case when={bar}>
 *     Else if bar is true.
 *   </Show.Case>
 *   <Show.Default>
 *     Else.
 *   </Show.Default>
 * </Show>
 * ```
 */
const Show = ({ children, ...props }: ShowProps) => {
  if ("when" in props) {
    const { when, fallback } = props;
    return whenify(when) ? children : fallback;
  }

  let fallback: React.ReactNode | undefined;

  const cases = ReactChildren.toArray(children);
  for (let i = 0; i < cases.length; i++) {
    const child = cases[i];
    if (isValidElement<ShowCaseProps>(child)) {
      if (child.type === ShowCase && whenify(child.props.when)) {
        return child.props.children;
      } else if (child.type === ShowDefault) {
        if (fallback) {
          console.warn("[certimate] ui: `Show` contains multiple `Show.Default` components. Only the first will be used.");
          continue;
        }
        fallback = child.props.children;
      } else {
        if (child.type !== ShowCase && child.type !== ShowDefault) {
          console.warn("[certimate] ui: `Show` contains an invalid child. Only `Show.Case` and `Show.Default` are allowed.");
        }
      }
    }
  }

  return fallback;
};

interface ShowCaseProps {
  children: React.ReactNode;
  when: Whenable;
}

/**
 * 条件渲染的 Case 组件。
 * 注意，当在 Show 组件内部使用 Show.Case 组件时，不能用其他组件包裹它。
 * @param {ShowCaseProps} param0
 * @returns
 */
const ShowCase = ({ children, when }: ShowCaseProps) => {
  return whenify(when) ? children : null;
};

interface ShowDefaultProps {
  children: React.ReactNode;
}

/**
 * 条件渲染的 Default 组件。
 * 注意，当在 Show 组件内部使用 Show.Default 组件时，不能用其他组件包裹它。
 * @param {ShowDefaultProps} param0
 * @returns
 */
const ShowDefault = ({ children }: ShowDefaultProps) => {
  return children;
};

export default Object.assign(Show, {
  Case: ShowCase,
  Default: ShowDefault,
});
