/** Turns the app's GridColumn definitions into TanStack Table v9 column definitions. */
import type { ColumnDef, SortFn } from "@tanstack/react-table";
import type { GridAggregation, GridColumn } from "../types/column.ts";
import {
  DETAIL_COLUMN,
  SELECT_COLUMN,
  type AnyRow,
  type GridFeatures,
} from "./features.ts";
import {
  columnType,
  formatByType,
  getCellValue,
  headerName,
  toDate,
} from "./format.ts";

const DEFAULT_COLUMN_WIDTH = 160;
const MIN_COLUMN_WIDTH = 60;
const NARROW_COLUMN_WIDTH = 44;

type GridColumnDef = ColumnDef<GridFeatures, AnyRow, unknown>;
type GridSortFn = SortFn<GridFeatures, AnyRow>;

const collator = new Intl.Collator(undefined, {
  numeric: true,
  sensitivity: "base",
});

/**
 * Ascending comparators. Empty values (null, undefined, "" and whitespace-only text, as the
 * filters count them) are `undefined` (see accessorFn), so sortUndefined puts them last in
 * both directions.
 */
const compareText: GridSortFn = (a, b, id) =>
  collator.compare(String(a.getValue(id)), String(b.getValue(id)));
const compareNumber: GridSortFn = (a, b, id) =>
  Number(a.getValue(id)) - Number(b.getValue(id));
const compareDate: GridSortFn = (a, b, id) =>
  (toDate(a.getValue(id))?.getTime() ?? 0) -
  (toDate(b.getValue(id))?.getTime() ?? 0);
const compareBoolean: GridSortFn = (a, b, id) =>
  Number(Boolean(a.getValue(id))) - Number(Boolean(b.getValue(id)));

const isEmptyValue = (value: unknown) =>
  value === null ||
  value === undefined ||
  (typeof value === "string" && value.trim() === "");

const AGGREGATION_FNS = {
  sum: "sum",
  avg: "mean",
  min: "min",
  max: "max",
  count: "count",
} as const satisfies Record<GridAggregation, string>;

export function buildColumnDefs<T>(
  columns: readonly GridColumn<T>[],
  options: {
    checkboxSelection: boolean;
    detailPanel: boolean;
    serverSide: boolean;
    enableGrouping: boolean;
  },
): GridColumnDef[] {
  const defs: GridColumnDef[] = [];

  if (options.detailPanel)
    defs.push({
      id: DETAIL_COLUMN,
      header: "",
      size: NARROW_COLUMN_WIDTH,
      enableSorting: false,
      enableHiding: false,
      enableResizing: false,
      enablePinning: false,
      enableGrouping: false,
    });
  if (options.checkboxSelection)
    defs.push({
      id: SELECT_COLUMN,
      header: "",
      size: NARROW_COLUMN_WIDTH,
      enableSorting: false,
      enableHiding: false,
      enableResizing: false,
      enablePinning: false,
      enableGrouping: false,
    });

  for (const column of columns) {
    const type = columnType(column);
    const sortFn: GridSortFn =
      type === "select"
        ? // Sort select columns by what people read, not the stored value.
          (a, b, id) =>
            collator.compare(
              formatByType(column, a.getValue(id)),
              formatByType(column, b.getValue(id)),
            )
        : {
            text: compareText,
            number: compareNumber,
            date: compareDate,
            boolean: compareBoolean,
          }[type];

    defs.push({
      id: column.field,
      header: headerName(column),
      accessorFn: (row: AnyRow) => {
        const value = getCellValue(column, row as T);
        return isEmptyValue(value) ? undefined : value;
      },
      size: column.width ?? DEFAULT_COLUMN_WIDTH,
      minSize: column.minWidth ?? MIN_COLUMN_WIDTH,
      maxSize: column.maxWidth ?? 1000,
      enableSorting: column.sortable ?? true,
      sortFn,
      sortUndefined: "last",
      // Every type sorts ascending first (TanStack's auto would start numbers descending).
      sortDescFirst: false,
      enableHiding: column.hideable ?? true,
      enableResizing: column.resizable ?? true,
      enablePinning: column.pinnable ?? true,
      enableGrouping:
        options.enableGrouping &&
        !options.serverSide &&
        (column.groupable ?? true),
      ...(column.aggregation && {
        aggregationFn: AGGREGATION_FNS[column.aggregation],
      }),
      meta: { column },
    });
  }
  return defs;
}
