import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";

import useAppSettings from "./useAppSettings";

export interface UsePaginationParamsOptions {
  defaultPage?: number;
  defaultPageSize?: number;
  syncUrl?: boolean;
  pagePropName?: string;
  pageSizePropName?: string;
}

export interface UsePaginationParamsReturns {
  page: number;
  pageSize: number;
  setPage: React.Dispatch<React.SetStateAction<number>>;
  setPageSize: React.Dispatch<React.SetStateAction<number>>;
}

/**
 * 获取分页参数。
 * @param {UsePaginationParamsOptions} options
 * @returns {UsePaginationParamsReturns}
 */
const usePaginationParams = ({
  defaultPage,
  defaultPageSize,
  syncUrl = true,
  pagePropName = "page",
  pageSizePropName = "perPage",
}: UsePaginationParamsOptions): UsePaginationParamsReturns => {
  const [searchParams, setSearchParams] = useSearchParams();

  const { appSettings } = useAppSettings();

  const [page, setPage] = useState<number>(() => {
    if (syncUrl) {
      const pageParam = searchParams.get(pagePropName);
      if (pageParam) {
        return parseInt(pageParam) || +defaultPage! || 1;
      }
    }
    return +defaultPage! || 1;
  });

  const [pageSize, setPageSize] = useState<number>(() => {
    if (syncUrl) {
      const perPageParam = searchParams.get(pageSizePropName);
      if (perPageParam) {
        return parseInt(perPageParam) || +defaultPageSize! || appSettings.defaultPerPage!;
      }
    }
    return +defaultPageSize! || appSettings.defaultPerPage!;
  });

  useEffect(() => {
    setSearchParams(
      (prev) => {
        if (syncUrl) {
          prev.set(pagePropName, page.toString());
        }
        return prev;
      },
      { replace: true }
    );
  }, [syncUrl, page, pagePropName]);

  useEffect(() => {
    setSearchParams(
      (prev) => {
        if (syncUrl) {
          prev.set(pageSizePropName, pageSize.toString());
        }
        return prev;
      },
      { replace: true }
    );
  }, [syncUrl, pageSize, pageSizePropName]);

  return {
    page,
    pageSize,
    setPage,
    setPageSize,
  };
};

export default usePaginationParams;
