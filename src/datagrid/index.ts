/**
 * The data grid for platform apps. See README.md.
 *
 *   import { DataGrid, defineColumns } from "tablergrid";
 */
export { DataGrid } from "./components/data-grid.tsx";
export { csvField } from "./export/csv.ts";
export { defineColumns } from "./types/column.ts";
export {
  actionsColumn,
  renderGridIcon,
  type GridIcon,
  type RowAction,
} from "./columns/actions-column.tsx";
export type {
  GridAggregation,
  GridAlign,
  GridCellParams,
  GridColumn,
  GridOption,
} from "./types/column.ts";
export type {
  DataGridProps,
  GridCellEdit,
  GridDensity,
  GridPaginationMode,
  GridSavedView,
  GridSelection,
  GridServerSource,
  GridSortItem,
  GridState,
} from "./types/grid.ts";

// The request/response contract, for writing `fetchRows`.
export {
  EMPTY_FILTER_MODEL,
  encodeGridRequest,
  type GridFilterItem,
  type GridFilterModel,
  type GridPage,
  type GridRequest,
} from "./contract.ts";

// Simple list endpoints (page/perPage/q/sort/dir + single-value filters).
export {
  fromListResponse,
  listSource,
  SERVER_FILTER_OPERATORS,
  toListParams,
  type ListParams,
  type ListResponse,
} from "./server-adapter.ts";
export { GridSelect } from "./components/toolbar/grid-select.tsx";

// Translations.
export {
  DEFAULT_LOCALE_TEXT,
  type GridLocaleText,
  type GridLocaleTextOverrides,
} from "./core/locale-text.ts";
