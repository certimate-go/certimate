import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";

import useAppSettings from "./useAppSettings";

export interface UsePaginationParamsOptions {
  syncUrl?: boolean;
  defaultPage?: number;
  defaultPageSize?: number;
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
const usePaginationParams = ({ syncUrl = true, defaultPage, defaultPageSize }: UsePaginationParamsOptions): UsePaginationParamsReturns => {
  const [searchParams, setSearchParams] = useSearchParams();

  const { appSettings } = useAppSettings();

  const [page, setPage] = useState<number>(() => {
    if (syncUrl) {
      const pageParam = searchParams.get("page");
      if (pageParam) {
        return parseInt(pageParam) || +defaultPage! || 1;
      }
    }
    return +defaultPage! || 1;
  });

  const [pageSize, setPageSize] = useState<number>(() => {
    if (syncUrl) {
      const perPageParam = searchParams.get("perPage");
      if (perPageParam) {
        return parseInt(perPageParam) || +defaultPageSize! || appSettings.defaultPerPage!;
      }
    }
    return +defaultPageSize! || appSettings.defaultPerPage!;
  });

  useEffect(() => {
    setSearchParams((prev) => {
      if (syncUrl) {
        prev.set("page", page.toString());
      }
      return prev;
    });
  }, [syncUrl, page]);

  useEffect(() => {
    setSearchParams((prev) => {
      if (syncUrl) {
        prev.set("perPage", pageSize.toString());
      }
      return prev;
    });
  }, [syncUrl, pageSize]);

  return {
    page,
    pageSize,
    setPage,
    setPageSize,
  };
};

export default usePaginationParams;
