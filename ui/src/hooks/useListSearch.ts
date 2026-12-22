import { useSearchParams } from "react-router-dom";

import { type FilterSearchField, type FilterSearchValue } from "@/components/FilterSearch";
import { type SortDirectionType, decodeSorter, encodeSorter } from "@/utils/sort";

import useAppSettings from "./useAppSettings";

const positiveInt = (value: string | null, fallback: number) => {
  const n = Number(value);
  return Number.isSafeInteger(n) && n > 0 ? n : fallback;
};

// 已提交的查询以 URL 为准。筛选和翻页一次写入，前进、后退时也能还原同一组条件。
const useListSearch = (fields: FilterSearchField[]) => {
  const [params, setParams] = useSearchParams();
  const { appSettings } = useAppSettings();
  const page = positiveInt(params.get("page"), 1);
  const pageSize = positiveInt(params.get("perPage"), appSettings.defaultPerPage!);
  const sorter = decodeSorter(params.get("sortBy"));
  const sorters: { field: string; direction: SortDirectionType } = { field: sorter.value || "created", direction: sorter.direction || "desc" };

  const keyword = params.get("keyword")?.trim() ?? "";
  const filters: FilterSearchValue["filters"] = {};
  for (const { key, options } of fields) {
    const value = params.get(key);
    if (value && (!options || options.some((option) => option.value === value))) filters[key] = value;
  }

  const update = (changes: Record<string, string | undefined>, nextPage = 1, nextSize = pageSize) => {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    next.set("page", String(nextPage));
    next.set("perPage", String(nextSize));
    if (next.toString() !== params.toString()) setParams(next);
  };

  const onSearch = (query: FilterSearchValue, recordId?: string) => {
    const changes: Record<string, string | undefined> = { keyword: recordId ?? query.keyword };
    for (const { key } of fields) changes[key] = query.filters[key];
    update(changes);
  };

  return {
    searchProps: { fields, value: { keyword, filters }, onSearch },
    filtersHasValue: !!keyword || Object.keys(filters).length > 0,
    handleFilterReset: () => onSearch({ keyword: "", filters: {} }),
    page,
    pageSize,
    handlePaginationChange: (nextPage: number, nextSize: number) => update({}, nextSize === pageSize ? nextPage : 1, nextSize),
    sorters,
    handleSorterChange: (field: string, direction: SortDirectionType) => update({ sortBy: encodeSorter(field, direction) }),
  };
};

export default useListSearch;
