/**
 * What an export contains: the visible columns in their current order, and the rows chosen
 * (what's shown after filters and sorting, the selection, or for server grids every matching
 * row fetched page by page).
 */
import { GRID_MAX_PAGE_SIZE } from "../contract.ts";
import type { GridContextValue } from "../core/use-data-grid.ts";
import {
  columnType,
  formatCellValue,
  getCellValue,
  toDate,
} from "../core/format.ts";
import type { AnyRow } from "../core/features.ts";
import type { GridColumn } from "../types/column.ts";

/** Server grids: "All matching rows" stops here, so an export can't run away. */
export const MAX_EXPORT_ROWS = 10_000;

export type ExportScope = "shown" | "selected" | "all";
export type ExportCell = string | number | boolean | Date | null;
export type ExportTable = {
  columns: GridColumn<AnyRow>[];
  /** Pixel widths, for Excel column widths. */
  widths: number[];
  rows: ExportCell[][];
};

/**
 * The table to export. `signal` cancels fetching every matching row (scope "all" on a server
 * grid); the promise then rejects with the signal's reason.
 */
export async function collectExport(
  grid: GridContextValue,
  scope: ExportScope,
  signal?: AbortSignal,
): Promise<ExportTable> {
  const { table } = grid;
  const leafColumns = [
    ...table.getStartVisibleLeafColumns(),
    ...table.getCenterVisibleLeafColumns(),
    ...table.getEndVisibleLeafColumns(),
  ].filter((c) => {
    const def = c.columnDef.meta?.column;
    return def && def.exportable !== false;
  });
  const columns = leafColumns.map((c) => c.columnDef.meta!.column!);

  let rows: readonly AnyRow[];
  if (scope === "selected") rows = grid.selection.rows;
  else if (scope === "all" && grid.serverSide) rows = await fetchAll(grid, signal);
  else if (grid.serverSide) rows = grid.data.rows;
  else
    // Every filtered row in the current sort order (group rows left out).
    rows = table
      .getSortedRowModel()
      .flatRows.filter((r) => !r.getIsGrouped())
      .map((r) => r.original);

  return {
    columns,
    widths: leafColumns.map((c) => c.getSize()),
    rows: rows.map((row) => columns.map((column) => exportCell(column, row))),
  };
}

function exportCell(column: GridColumn<AnyRow>, row: AnyRow): ExportCell {
  if (column.exportValue) return column.exportValue(row);
  const value = getCellValue(column, row);
  if (value === null || value === undefined || value === "") return null;
  switch (columnType(column)) {
    case "number": {
      const n = Number(value);
      return Number.isFinite(n) ? n : String(value);
    }
    case "date":
      return toDate(value);
    case "boolean":
      return Boolean(value);
    default:
      return formatCellValue(column, value, row);
  }
}

/**
 * Every matching row, page by page. Stops at an empty page, at the total when the source knows
 * it, or at MAX_EXPORT_ROWS. A short page doesn't end it: an endpoint whose real perPage limit is
 * below the one asked for answers every page short, and the next page still has rows.
 */
async function fetchAll(grid: GridContextValue, signal?: AbortSignal): Promise<AnyRow[]> {
  const source = grid.props.dataSource!;
  const abort = signal ?? new AbortController().signal;
  const rows: AnyRow[] = [];
  const pageSize = source.maxPageSize ?? GRID_MAX_PAGE_SIZE;
  for (let page = 0; rows.length < MAX_EXPORT_ROWS; page++) {
    abort.throwIfAborted();
    const result = await source.fetchRows(
      { ...grid.data.request, page, pageSize },
      abort,
    );
    abort.throwIfAborted();
    rows.push(...result.rows);
    if (
      result.rows.length === 0 ||
      (!result.rowCountUnknown && rows.length >= result.rowCount)
    )
      break;
  }
  return rows.slice(0, MAX_EXPORT_ROWS);
}
