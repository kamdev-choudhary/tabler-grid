import type { GridFilterModel, GridPage, GridRequest } from "../contract.ts";
import type { ReactNode } from "react";
import type { GridColumn } from "./column.ts";
import type { GridLocaleTextOverrides } from "../core/locale-text.ts";

export type GridDensity = "compact" | "standard" | "comfortable";

/**
 * How people move through many rows:
 *
 * - "pages": page controls in the footer, one page at a time.
 * - "infinite": scroll to the end to load the next page; loaded rows stay (a feed).
 * - "lazy" (`dataSource` grids): the scrollbar covers every matching row from the start, and
 *   rows load in blocks around wherever people scroll or jump to (placeholders until then).
 *   For very long lists people dip into. Without a `dataSource` it works like "infinite".
 */
export type GridPaginationMode = "pages" | "infinite" | "lazy";

/** One column of the grid's sort, by column id (the field). The request sent to a server uses `GridSortItem` (`{ field, desc }`) from `tablergrid/contract`. */
export type GridSortingItem = { id: string; desc: boolean };

/**
 * Everything a person can change about how the grid looks. Kept in the URL (`syncUrl`) and in
 * saved views, so it is plain JSON.
 */
export interface GridState {
  sorting: GridSortingItem[];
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
 * Server-side data loaded by the grid itself, with any fetch function (no data library needed).
 * The grid sends page, sort, filters and search; the server returns one page and the total. Pages
 * are cached for `staleTime`, the previous page stays on screen while the next loads, and a request
 * that's no longer wanted is aborted. The request contract is in `tablergrid/contract`:
 *
 *   dataSource={{
 *     fetchRows: async (request, signal) =>
 *       (await fetch(`/api/bookings?${new URLSearchParams(encodeGridRequest(request))}`, { signal })).json(),
 *   }}
 *
 * To load data with your own library instead (TanStack Query, SWR, …), leave this out and pass
 * `rows` with `rowCount`; see `rowCount`.
 */
export interface GridServerSource<TRow> {
  /** Loads one page. Throwing (or rejecting) shows the error state with "Try again". */
  fetchRows: (
    request: GridRequest,
    signal: AbortSignal,
  ) => Promise<GridPage<TRow>>;
  /**
   * Change it to drop cached pages and load again, for example after saving a row, or when
   * something outside the grid that `fetchRows` reads changes. Compared by value.
   */
  key?: unknown;
  /** How long a loaded page is reused without asking again, in ms. Default 30 seconds. */
  staleTime?: number;
  /** Biggest page the endpoint serves; "Export all" pages at this size. Default GRID_MAX_PAGE_SIZE. */
  maxPageSize?: number;
  /**
   * Lazy mode: rows per request (one block). Default 100, at most `maxPageSize`. A block is an
   * ordinary request: `page` is the block number and `pageSize` this.
   */
  blockSize?: number;
  /**
   * Lazy mode: how many blocks to keep in memory; the ones viewed longest ago are dropped (and
   * load again if people come back). Default 10, never fewer than the view needs plus two.
   */
  maxBlocks?: number;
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

  /**
   * The rows. Without `rowCount`, every row: the grid filters, sorts, groups and pages them.
   * With `rowCount`, the rows your server returned for the current request, shown as they are
   * (in infinite mode, every row loaded so far).
   */
  rows?: readonly TRow[];
  /**
   * Pages, sorts and filters on your server with your own data loading (TanStack Query, SWR,
   * RTK Query, …): pass `rows` for the current request and the number of rows matching it here,
   * and load what `onRequestChange` asks for.
   */
  rowCount?: number;
  /** With `rowCount`: more rows match than your server counted; the footer shows "N+". */
  rowCountCapped?: boolean;
  /** Server-side data the grid loads itself (instead of `rows`). */
  dataSource?: GridServerSource<TRow>;
  /**
   * Server grids: the request for what's on screen (page, sort, filters, search), on every change.
   * With `rowCount`, load it and pass the result as `rows`.
   */
  onRequestChange?: (request: GridRequest) => void;
  /** `dataSource` grids: each page as it lands (with the endpoint's `meta`), not placeholder data. */
  onPageLoad?: (page: GridPage<TRow>) => void;
  /** Show that rows are loading: skeleton rows at first, then a spinner while keeping the rows. */
  loading?: boolean;
  /**
   * Show an error (with "Try again" when `onRefresh` is set): in place of the rows when there
   * are none, and above the rows when some are on screen.
   */
  error?: unknown;

  /** Default "pages". "lazy" needs a `dataSource` (see GridPaginationMode). */
  paginationMode?: GridPaginationMode;
  /** Default [25, 50, 100]. */
  pageSizeOptions?: number[];

  /**
   * Adds a checkbox column. Shift-click selects a range.
   *
   * Selection is by row id (`getRowId`). It survives sorting, paging, filtering and search
   * (rows hidden by a filter stay selected). With client `rows`, ids of rows no longer in
   * `rows` at all (deleted) are dropped, so bulk actions never act on rows that are gone.
   * Server grids keep every selected id, since rows of other pages can't be checked.
   */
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
   * each grid in the app. Saved views (and the URL state) are read after the first render, so
   * server-rendered markup hydrates without a mismatch. Changing it after mount reads the
   * views and the URL of the new key; views are always written under the current key.
   */
  stateKey?: string;
  /** Keep the grid state in the URL (shareable links, survives refresh). Needs `stateKey`. */
  syncUrl?: boolean;
  /**
   * Starting state (merged over the defaults from the columns). Read on mount, and again when
   * the set of column fields or `stateKey` changes (columns that arrive asynchronously): the
   * start is derived again from the new columns, `initialState` and the URL, and anything
   * people changed since stays on top. Other later changes to `initialState` are ignored.
   */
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

  /** Number and date formatting locale (BCP 47, e.g. "de-DE"). Default: the browser's. */
  locale?: string;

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
