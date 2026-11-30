/**
 * Client-side filtering: the filter model (shared with the server, see
 * ./contract.ts) plus the search box, applied before rows reach the table.
 */
import { matchesFilterModel, type GridFilterModel } from "../contract.ts";
import type { GridColumn } from "../types/column.ts";
import { DEFAULT_LOCALE_TEXT, type BooleanText } from "./locale-text.ts";
import {
  columnType,
  formatCellValue,
  getCellValue,
  isSearchable,
} from "./format.ts";

export function filterRows<T>(
  rows: readonly T[],
  columns: readonly GridColumn<T>[],
  filters: GridFilterModel,
  search: string,
  text: BooleanText = DEFAULT_LOCALE_TEXT,
  /** Search matches numbers and dates as the grid shows them, in this locale. */
  locale?: string,
): readonly T[] {
  const byField = new Map(columns.map((c) => [c.field, c]));
  const needle = search.trim().toLocaleLowerCase();
  const searchable = needle ? columns.filter(isSearchable) : [];
  if (!needle && filters.items.length === 0) return rows;

  return rows.filter((row) => {
    if (
      !matchesFilterModel(
        filters,
        (field) => {
          const column = byField.get(field);
          return column ? getCellValue(column, row) : undefined;
        },
        (field) => {
          const column = byField.get(field);
          return column ? columnType(column) : undefined;
        },
      )
    )
      return false;
    if (!needle) return true;
    return searchable.some((column) =>
      formatCellValue(column, getCellValue(column, row), row, text, locale)
        .toLocaleLowerCase()
        .includes(needle),
    );
  });
}
