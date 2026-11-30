import type { GridFilterModel, GridPage, GridRequest } from "../contract.ts";
import type { ReactNode } from "react";
import type { GridColumn } from "./column.ts";
import type { GridLocaleTextOverrides } from "../core/locale-text.ts";

export type GridDensity = "compact" | "standard" | "comfortable";

/** "pages" shows page controls; "infinite" loads more rows as you scroll. */
export type GridPaginationMode = "pages" | "infinite";

export type GridSortItem = { id: string; desc: boolean };

/**
 * Everything a person can change about how the grid looks. Kept in the URL (`syncUrl`) and in
 * saved views, so it is plain JSON.
 */
export interface GridState {
  sorting: GridSortItem[];
  filters: GridFilterModel;
  search: string;
  columnVisibility: Record<string, boolean>;
  /** Order of the unpinned columns, by field. */
  columnOrder: string[];
  columnPinning: { start: string[]; end: string[] };
  columnSizing: Record<string, number>;
  grouping: string[];
  pagination: { pageIndex: number; pageSize: number };
  density: GridDensity;
}

/** A named grid state saved in this browser. */
export type GridSavedView = {
  id: string;
  name: string;
  state: Partial<GridState>;
  createdAt: string;
};

/**
 * Server-side data. The grid sends page, sort, filters and search; the server returns one page
 * and the total. The request contract is in `tablergrid/contract`:
 *
 *   dataSource={{
 *     queryKey: ["bookings"],
 *     fetchRows: async (request, signal) =>
 *       (await fetch(`/api/bookings?${new URLSearchParams(encodeGridRequest(request))}`, { signal })).json(),
 *   }}
 */
export interface GridServerSource<TRow> {
  /** Base TanStack Query key; the request is appended. Invalidate it to refresh the grid. */
  queryKey: readonly unknown[];
  fetchRows: (
    request: GridRequest,
    signal: AbortSignal,
  ) => Promise<GridPage<TRow>>;
  /** How long a page stays fresh, in ms. Default 30 seconds. */
  staleTime?: number;
  /** Biggest page the endpoint serves; "Export all" pages at this size. Default GRID_MAX_PAGE_SIZE. */
  maxPageSize?: number;
}

export type GridSelection<TRow> = {
  ids: string[];
  /** Selected rows that are currently loaded (server grids can't return unloaded rows). */
  rows: TRow[];
  clear: () => void;
  /** Server grids: every row the current query matches is selected, not only `ids`. Act on the query. */
  allMatching: boolean;
  /** The selection's real size (the match count when `allMatching`). */
  matchingCount: number;
};

export type GridCellEdit<TRow> = {
  row: TRow;
  field: string;
  value: unknown;
  previous: unknown;
};

export interface DataGridProps<TRow> {
  columns: readonly GridColumn<TRow>[];
  /** Stable id of a row (used for selection, editing and keeping scroll position). */
  getRowId: (row: TRow) => string;

  /** Client-side data: every row; the grid filters, sorts, groups and pages it. */
  rows?: readonly TRow[];
  /** Server-side data (instead of `rows`). */
  dataSource?: GridServerSource<TRow>;
  /** Server grids: the request for what's on screen (filters, search, sort, page), on every change. */
  onRequestChange?: (request: GridRequest) => void;
  /** Server grids: each page as it lands (with the endpoint's `meta`), not placeholder data. */
  onPageLoad?: (page: GridPage<TRow>) => void;
  /** Client-side grids: show a loading state (e.g. while `rows` are fetched). */
  loading?: boolean;
  /** Client-side grids: show an error state. */
  error?: unknown;

  /** Default "pages". */
  paginationMode?: GridPaginationMode;
  /** Default [25, 50, 100]. */
  pageSizeOptions?: number[];

  /** Adds a checkbox column. Shift-click selects a range. */
  checkboxSelection?: boolean;
  isRowSelectable?: (row: TRow) => boolean;
  onSelectionChange?: (selection: GridSelection<TRow>) => void;
  /** Buttons shown when rows are selected, e.g. "Delete selected". */
  bulkActions?: (selection: GridSelection<TRow>) => ReactNode;

  /** The page's own controls (buttons, tabs, a filter select…) on the start side of the toolbar. The grid's own controls are icons on the end. */
  toolbarActions?: ReactNode;
  /**
   * Shows a refresh button in the toolbar that calls this (e.g. a query's refetch). It spins
   * until a returned promise settles, and while the grid is fetching.
   */
  onRefresh?: () => unknown;
  /** Adds an expand toggle per row; the panel shows under the row. */
  renderDetailPanel?: (row: TRow) => ReactNode;
  /** Called when an editable cell is saved. Throw (or reject) to show an error and revert. */
  onCellEdit?: (edit: GridCellEdit<TRow>) => void | Promise<void>;
  onRowClick?: (row: TRow) => void;
  /** Extra classes for a data row. */
  getRowClassName?: (row: TRow) => string | undefined;

  /** Server grids: offer "Select all N" across pages; bulk actions then get `allMatching`. */
  selectAllMatching?: boolean;
  /** Changing it goes back to the first page (narrowing done outside the grid, e.g. tabs). */
  resetPageKey?: unknown;
  /** Narrowing done outside the grid, so "No rows match" counts it and its Clear resets it. */
  externalFilter?: { active: boolean; clear: () => void };
  /** Default true. False hides the AND/OR choice (server grids whose endpoint only ANDs). */
  enableFilterLogic?: boolean;

  /**
   * Turns on saved views and names the URL parameter, e.g. "bookings". Use a different key for
   * each grid in the app.
   */
  stateKey?: string;
  /** Keep the grid state in the URL (shareable links, survives refresh). Needs `stateKey`. */
  syncUrl?: boolean;
  /** Starting state (merged over the defaults from the columns). */
  initialState?: Partial<GridState>;
  /**
   * Controlled state. Each key given here is the app's: the grid shows it and reports changes
   * through `onStateChange` instead of keeping its own. Keys left out stay with the grid.
   */
  state?: Partial<GridState>;
  /**
   * Every change to the grid's state, controlled or not, with the whole next state (also when a
   * saved view is applied, Reset is used, or the URL differs from the defaults on load).
   * Reported after render.
   */
  onStateChange?: (state: GridState) => void;

  /**
   * The grid's words in another language. Any key left out keeps its English default; see
   * `DEFAULT_LOCALE_TEXT`. `searchPlaceholder` and `emptyTitle` props win over their keys here.
   */
  localeText?: GridLocaleTextOverrides;

  /** Search box placeholder. Default "Search…" (or `localeText.searchPlaceholder`). */
  searchPlaceholder?: string;

  /** Each default true (grouping only applies to client-side grids). */
  enableSearch?: boolean;
  enableFilters?: boolean;
  enableColumnMenu?: boolean;
  enableColumnReorder?: boolean;
  enableGrouping?: boolean;
  enableExport?: boolean;
  enableDensity?: boolean;

  /**
   * Height of the scrolling area. Default 560px. Always a fixed height, never sized to the rows:
   * lists keep one shape. "fill" (for a list that's the last thing on its page) makes the grid end
   * at the bottom of the window, measured from where it starts, so the page itself doesn't scroll.
   * Otherwise a number or a CSS length.
   */
  height?: "fill" | number | string;
  /** File name for exports, without extension. Default "export". */
  exportFileName?: string;
  /** Shown when there are no rows at all: a title (default "Nothing here yet"), a line under it, and an action. */
  emptyTitle?: string;
  emptyMessage?: ReactNode;
  emptyAction?: ReactNode;
  /** Accessible name of the grid. */
  "aria-label"?: string;
  className?: string;
}
