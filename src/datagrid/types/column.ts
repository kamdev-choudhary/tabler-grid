import type { GridColumnType, GridFilterOperator } from "../contract.ts";
import type { ReactNode } from "react";

/** Totals shown in grouped rows and in the summary row at the bottom. */
export type GridAggregation = "sum" | "avg" | "min" | "max" | "count";

export type GridAlign = "start" | "center" | "end";

/** One choice of a `select` column. */
export type GridOption = { value: string; label: string };

/** What a custom cell renderer receives. */
export type GridCellParams<TRow> = {
  row: TRow;
  field: string;
  /** The raw value (from `valueGetter` or `row[field]`). */
  value: unknown;
  /** The value as text, after `valueFormatter` or the type's default format. */
  formatted: string;
};

/**
 * One column of a DataGrid. Only `field` is required; everything else has a sensible default
 * driven by `type` (filter operators, sorting, alignment, formatting, editor, export).
 */
export interface GridColumn<TRow> {
  /** Unique id; also the property read from the row when there's no `valueGetter`. */
  field: string;
  /** Header text. Defaults to `field`. */
  headerName?: string;
  /** Shown as a tooltip on the header. */
  description?: string;
  /** Default "text". */
  type?: GridColumnType;

  /** Computes the value from the row (default: `row[field]`). Used for sort, filter, export. */
  valueGetter?: (row: TRow) => unknown;
  /** Turns the value into display text (also used by search and export). */
  valueFormatter?: (value: unknown, row: TRow) => string;
  /** Custom cell content. Without it the formatted value is shown. */
  renderCell?: (params: GridCellParams<TRow>) => ReactNode;
  /** Choices of a `select` column (filter list, editor, labels). */
  options?: readonly GridOption[];

  /** Width in pixels. Default 160 (checkbox-like columns are narrower). */
  width?: number;
  minWidth?: number;
  maxWidth?: number;
  /** Default: end for numbers, start for everything else. */
  align?: GridAlign;
  /** Starts pinned to the start or end edge. */
  pinned?: "start" | "end";
  /** Starts hidden (people can show it from the Columns menu). */
  hidden?: boolean;

  /** Each defaults to true. */
  sortable?: boolean;
  filterable?: boolean;
  /** Operators offered in the filter panel; default all of the type's. Server grids list what the endpoint takes. */
  filterOperators?: readonly GridFilterOperator[];
  /** Included in the search box. Default true for text and select columns. */
  searchable?: boolean;
  hideable?: boolean;
  resizable?: boolean;
  pinnable?: boolean;
  /** Can rows be grouped by this column (client-side grids only). Default true. */
  groupable?: boolean;

  /** Total shown in group rows and the summary row (client-side grids). */
  aggregation?: GridAggregation;
  /**
   * Turns a total into text (e.g. bytes → "4.9 MB"). `valueFormatter` isn't used for totals,
   * since it may read the row and a total has none. Default: the type's format.
   */
  aggregationFormatter?: (value: number) => string;

  /** Double-click or Enter to edit. Needs `onCellEdit` on the grid. */
  editable?: boolean | ((row: TRow) => boolean);
  /** Return a message to reject an edited value. */
  validate?: (value: unknown, row: TRow) => string | null | undefined;

  /** Default true. Columns with only custom content (e.g. buttons) usually set false. */
  exportable?: boolean;
  /** The value written to CSV/Excel. Default: the raw value (dates and numbers stay typed). */
  exportValue?: (row: TRow) => string | number | boolean | Date | null;
}

/** Declares columns with full type checking of the row type. */
export function defineColumns<TRow>(
  columns: GridColumn<TRow>[],
): GridColumn<TRow>[] {
  return columns;
}
