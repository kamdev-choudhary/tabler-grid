/**
 * The TanStack Table v9 feature registry every grid uses. Module-level and stable, as v9
 * requires. Filtering is not here on purpose: the grid applies its own filter model (AND/OR,
 * several conditions per column) before rows reach the table, and sends the same model to the
 * server (core/filtering.ts).
 */
import {
  aggregationFn_count,
  aggregationFn_max,
  aggregationFn_mean,
  aggregationFn_min,
  aggregationFn_sum,
  columnGroupingFeature,
  columnOrderingFeature,
  columnPinningFeature,
  columnResizingFeature,
  columnSizingFeature,
  columnVisibilityFeature,
  createExpandedRowModel,
  createGroupedRowModel,
  createPaginatedRowModel,
  createSortedRowModel,
  metaHelper,
  rowAggregationFeature,
  rowExpandingFeature,
  rowPaginationFeature,
  rowSelectionFeature,
  rowSortingFeature,
  tableFeatures,
  type Cell,
  type Column,
  type Header,
  type ReactTable,
  type Row,
} from "@tanstack/react-table";
import type { GridColumn } from "../types/column.ts";

/** Built-in columns added by the grid. */
export const SELECT_COLUMN = "__select";
export const DETAIL_COLUMN = "__detail";

export type GridColumnMeta = {
  /** The app's column definition; absent for the grid's own columns. */
  // oxlint-disable-next-line typescript/no-explicit-any -- erased at the table boundary
  column?: GridColumn<any>;
};

export const gridFeatures = tableFeatures({
  columnMeta: metaHelper<GridColumnMeta>(),
  columnVisibilityFeature,
  columnOrderingFeature,
  columnSizingFeature,
  columnResizingFeature,
  columnPinningFeature,
  rowAggregationFeature,
  aggregationFns: {
    sum: aggregationFn_sum,
    mean: aggregationFn_mean,
    min: aggregationFn_min,
    max: aggregationFn_max,
    count: aggregationFn_count,
  },
  columnGroupingFeature,
  groupedRowModel: createGroupedRowModel(),
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  rowExpandingFeature,
  expandedRowModel: createExpandedRowModel(),
  rowPaginationFeature,
  paginatedRowModel: createPaginatedRowModel(),
  rowSelectionFeature,
});

export type GridFeatures = typeof gridFeatures;

/**
 * Inside the grid the row type is erased: TanStack's types are invariant in the row type, and
 * the app's TRow only matters at the public API (columns, callbacks), which stays typed.
 */
// oxlint-disable-next-line typescript/no-explicit-any -- see above
export type AnyRow = any;
export type GridTable = ReactTable<GridFeatures, AnyRow>;
export type GridRow = Row<GridFeatures, AnyRow>;
export type GridCell = Cell<GridFeatures, AnyRow, unknown>;
export type GridHeader = Header<GridFeatures, AnyRow, unknown>;
export type GridTableColumn = Column<GridFeatures, AnyRow, unknown>;
