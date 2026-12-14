import { useState } from "react";

export interface DrawerBaseProps {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

export interface UseAntdDrawerReturns<P extends DrawerBaseProps = DrawerBaseProps> {
  drawerProps: P;
  open: () => void;
  close: () => void;
}

/**
 * 生成并获取一个 antd 抽屉的业务参数。
 * 通常为配合 `antd.Drawer` 组件使用，以减少样板代码。
 * @returns {UseAntdDrawerReturns}
 */
const useAntdDrawer = <P extends DrawerBaseProps = DrawerBaseProps>(): UseAntdDrawerReturns<P> => {
  const [open, setOpen] = useState(false);

  const onOpenChange = (open: boolean) => {
    setOpen(open);
  };

  return {
    drawerProps: {
      open,
      onOpenChange,
    } as P,
    open: () => setOpen(true),
    close: () => setOpen(false),
  };
};

export default useAntdDrawer;
