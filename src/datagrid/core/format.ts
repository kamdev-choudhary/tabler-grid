/** Reading and formatting cell values, the same way for display, search and export. */
import { GRID_FILTER_OPERATORS, type GridColumnType, type GridFilterOperator } from "../contract.ts";
import { formatDate, formatNumber } from "./locale.ts";
import type { GridAlign, GridColumn } from "../types/column.ts";
import { DEFAULT_LOCALE_TEXT, type BooleanText } from "./locale-text.ts";

export const columnType = <T>(column: GridColumn<T>): GridColumnType =>
  column.type ?? "text";

/** The raw value of a column for a row. */
export function getCellValue<T>(column: GridColumn<T>, row: T): unknown {
  return column.valueGetter
    ? column.valueGetter(row)
    : (row as Record<string, unknown>)[column.field];
}

/** "2026-11-09" or an ISO timestamp or a Date → Date, or null. */
export function toDate(value: unknown): Date | null {
  if (value === null || value === undefined || value === "") return null;
  if (value instanceof Date)
    return Number.isNaN(value.getTime()) ? null : value;
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [y, m, d] = value.split("-").map(Number);
    return new Date(y!, m! - 1, d);
  }
  const date = new Date(value as string | number);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** Display text for a value. `locale` (the grid's `locale` prop) formats numbers and dates. */
export function formatCellValue<T>(
  column: GridColumn<T>,
  value: unknown,
  row: T,
  text: BooleanText = DEFAULT_LOCALE_TEXT,
  locale?: string,
): string {
  if (column.valueFormatter) return column.valueFormatter(value, row);
  return formatByType(column, value, text, locale);
}

/** A total (summary row, group rows): the column's aggregationFormatter, else its type's format. */
export function formatAggregate<T>(
  column: GridColumn<T>,
  value: unknown,
  text: BooleanText = DEFAULT_LOCALE_TEXT,
  locale?: string,
): string {
  if (column.aggregationFormatter && typeof value === "number")
    return column.aggregationFormatter(value);
  return formatByType(column, value, text, locale);
}

/** Format without a row (aggregates, filter chips). `text` names booleans in the grid's language. */
export function formatByType<T>(
  column: GridColumn<T>,
  value: unknown,
  text: BooleanText = DEFAULT_LOCALE_TEXT,
  locale?: string,
): string {
  if (value === null || value === undefined || value === "") return "";
  switch (columnType(column)) {
    case "number": {
      const n = typeof value === "number" ? value : Number(value);
      return Number.isFinite(n) ? formatNumber(n, 2, locale) : String(value);
    }
    case "date": {
      // A day ("2026-11-09") as it is; an instant as its day in the business's zone; both in
      // the business's date format.
      if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value))
        return formatDate(value, locale);
      const date = toDate(value);
      return date ? formatDate(date, locale) : String(value);
    }
    case "boolean":
      return value ? text.yes : text.no;
    case "select":
      return (
        column.options?.find((o) => o.value === String(value))?.label ??
        String(value)
      );
    default:
      return String(value);
  }
}

export function columnAlign<T>(column: GridColumn<T>): GridAlign {
  return column.align ?? (columnType(column) === "number" ? "end" : "start");
}

export const isSearchable = <T>(column: GridColumn<T>) =>
  column.searchable ?? ["text", "select"].includes(columnType(column));

export const filterOperators = <T>(column: GridColumn<T>): readonly GridFilterOperator[] =>
  column.filterOperators ?? GRID_FILTER_OPERATORS[columnType(column)];

export const headerName = <T>(column: GridColumn<T>) =>
  column.headerName ?? column.field;
