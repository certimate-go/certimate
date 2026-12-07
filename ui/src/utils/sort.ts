export type SortDirectionType = "asc" | "desc";

export const decodeSorter = (str: string | null | undefined): { value?: string; direction?: SortDirectionType } => {
  if (!str) {
    return { value: undefined, direction: undefined };
  }

  const direction = str.startsWith("+") ? "asc" : str.startsWith("-") ? "desc" : void 0;
  const value = str.startsWith("+") || str.startsWith("-") ? str.slice(1) : str || void 0;
  return { value, direction };
};

export const encodeSorter = (value: string | null | undefined, direction: SortDirectionType | null | undefined): string | undefined => {
  if (!value) return void 0;
  if (!direction) return value || void 0;
  return `${direction === "asc" ? "+" : "-"}${value}`;
};
