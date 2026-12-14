import { startTransition, useState } from "react";
import { useGetState } from "ahooks";

import { type DrawerBaseProps } from "./useAntdDrawer";

export interface DrawerWithDataBaseProps<T = any> extends DrawerBaseProps {
  afterClose?: () => void;
  data?: T;
  loading?: boolean;
}

export interface UseAntdDrawerWithDataOptions<T = any> {
  shouldSafeUpdate?: (newData: T | undefined, oldData: T | undefined) => void | boolean;
}

export interface UseAntdDrawerWithDataReturns<T = any, P extends DrawerWithDataBaseProps<T> = DrawerWithDataBaseProps<T>> {
  drawerProps: P;
  open: (options: { data?: T; loading?: boolean }) => {
    safeUpdate: (options: { data?: T; loading?: boolean }) => void;
  };
  close: () => void;
}

/**
 * 生成并获取一个带可加载数据的 antd 抽屉的业务参数。
 * 通常为配合 `antd.Drawer` 组件使用，以减少样板代码。
 * @param {UseAntdDrawerWithDataOptions} options
 * @returns {UseAntdDrawerWithDataReturns}
 */
const useAntdDrawerWithData = <T = any, P extends DrawerWithDataBaseProps<T> = DrawerWithDataBaseProps<T>>({
  shouldSafeUpdate,
}: UseAntdDrawerWithDataOptions<T> = {}): UseAntdDrawerWithDataReturns<T, P> => {
  const [data, setData, getData] = useGetState<T>();
  const [loading, setLoading] = useState<boolean>();
  const [open, setOpen] = useState(false);

  const onOpenChange = (open: boolean) => {
    setOpen(open);
  };

  return {
    drawerProps: {
      afterClose: () => {
        startTransition(() => {
          if (!open) {
            setData(void 0);
            setLoading(void 0);
          }
        });
      },
      data,
      loading,
      open,
      onOpenChange,
    } as P,
    open: ({ data, loading }: { data?: T; loading?: boolean }) => {
      setData(data);
      setLoading(loading);
      setOpen(true);

      return {
        safeUpdate: ({ data, loading }: { data?: T; loading?: boolean }) => {
          if (data != null) {
            const ret = shouldSafeUpdate?.(data, getData());
            if (ret != null && !ret) return;

            setData(data);
          }

          if (loading != null) {
            setLoading(loading);
          }
        },
      };
    },
    close: () => {
      setOpen(false);
    },
  };
};

export default useAntdDrawerWithData;
