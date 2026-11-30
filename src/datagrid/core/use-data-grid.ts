/**
 * Puts a grid together: state (state/), rows (data/), column definitions (core/columns.ts) and
 * the TanStack table. Everything the grid's components need is returned as one context value.
 */
import {
  functionalUpdate,
  useTable,
  type RowSelectionState,
  type Updater,
} from "@tanstack/react-table";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { GridPage } from "../contract.ts";
import { gridDataMode, useGridData, type GridData } from "../data/use-grid-data.ts";
import {
  useCellEditing,
  type CellEditingApi,
} from "../editing/use-cell-editing.ts";
import { DEFAULT_PAGE_SIZE_OPTIONS, ROW_HEIGHTS } from "../state/grid-state.ts";
import { useGridState, type GridStateApi } from "../state/use-grid-state.ts";
import { useSavedViews } from "../state/use-saved-views.ts";
import type { GridColumn } from "../types/column.ts";
import type { DataGridProps, GridSelection, GridState } from "../types/grid.ts";
import { buildColumnDefs } from "./columns.ts";
import { mergeLocaleText, type GridLocaleText } from "./locale-text.ts";
import { clampedPageIndex } from "../utils/pagination.ts";
import {
  gridFeatures,
  type AnyRow,
  type GridRow,
  type GridTable,
} from "./features.ts";

/** Feature switches after defaults (what components check). */
type GridFlags = {
  search: boolean;
  filters: boolean;
  columnMenu: boolean;
  columnReorder: boolean;
  grouping: boolean;
  export: boolean;
  density: boolean;
  views: boolean;
  checkboxSelection: boolean;
  detailPanel: boolean;
  editing: boolean;
};

export type GridContextValue = {
  table: GridTable;
  props: DataGridProps<AnyRow>;
  columns: readonly GridColumn<AnyRow>[];
  byField: ReadonlyMap<string, GridColumn<AnyRow>>;
  flags: GridFlags;
  grid: GridStateApi;
  data: GridData<AnyRow>;
  serverSide: boolean;
  infinite: boolean;
  pageSizeOptions: number[];
  rowHeight: number;
  editing: CellEditingApi;
  views: ReturnType<typeof useSavedViews>;
  /** Every word the grid shows: the defaults with the app's `localeText` on top. */
  text: GridLocaleText;
  /** Number and date formatting locale (BCP 47); undefined means the browser's. */
  locale: string | undefined;
  selection: GridSelection<AnyRow>;
  /** "Select all N" is on offer (something is selected, and more rows match than are). */
  canSelectAll: boolean;
  selectAll: () => void;
};

export function useDataGrid<T>(props: DataGridProps<T>): GridContextValue {
  const columns = props.columns as readonly GridColumn<AnyRow>[];
  // A data source, or rows the app pages itself (`rowCount`): sorting, filtering and paging
  // happen on the server.
  const dataMode = gridDataMode(props);
  const serverSide = dataMode !== "client";
  const paginationMode = props.paginationMode ?? "pages";
  // Lazy scrolls through one long list, like infinite: no pages (see data/use-lazy-blocks.ts).
  const infinite = paginationMode !== "pages";
  const lazyWithoutSource = paginationMode === "lazy" && dataMode !== "dataSource";
  useEffect(() => {
    if (lazyWithoutSource && process.env.NODE_ENV !== "production")
      console.warn('DataGrid: paginationMode="lazy" needs a dataSource; it works like "infinite" here.');
  }, [lazyWithoutSource]);
  const pageSizeOptions = props.pageSizeOptions ?? DEFAULT_PAGE_SIZE_OPTIONS;

  const flags: GridFlags = {
    search: props.enableSearch ?? true,
    filters: props.enableFilters ?? true,
    columnMenu: props.enableColumnMenu ?? true,
    columnReorder: props.enableColumnReorder ?? true,
    grouping: (props.enableGrouping ?? true) && !serverSide,
    export: props.enableExport ?? true,
    density: props.enableDensity ?? true,
    views: Boolean(props.stateKey),
    checkboxSelection: Boolean(props.checkboxSelection),
    detailPanel: Boolean(props.renderDetailPanel),
    editing: Boolean(props.onCellEdit),
  };

  const text = useMemo(() => mergeLocaleText(props.localeText), [props.localeText]);

  const gridState = useGridState({
    columns,
    pageSizeOptions,
    checkboxSelection: flags.checkboxSelection,
    detailPanel: flags.detailPanel,
    initialState: props.initialState,
    state: props.state,
    onStateChange: props.onStateChange,
    stateKey: props.stateKey,
    syncUrl: Boolean(props.syncUrl),
  });
  const { set } = gridState;
  const rawState = gridState.state;

  // The page shown can differ from the state's page when the list shrank under it (client rows
  // filtered away, a server's rowCount after a delete). The correction is adjusted during
  // render (below, once the row count is known) and reported through onStateChange from an
  // effect; a controlled `pagination` the app doesn't update still shows a page that exists.
  const [pageFix, setPageFix] = useState<{ from: number; to: number } | null>(null);
  const shownPageIndex =
    pageFix && pageFix.from === rawState.pagination.pageIndex
      ? pageFix.to
      : rawState.pagination.pageIndex;
  const state = useStateWithPage(rawState, shownPageIndex);
  const grid: GridStateApi =
    state === rawState ? gridState : { ...gridState, state };

  // Narrowing from outside the grid (tabs, a page-level select) goes back to the first page.
  // Adjusted during render, so no request goes out for a page the new set doesn't have.
  const [pageKey, setPageKey] = useState(props.resetPageKey);
  if (!Object.is(pageKey, props.resetPageKey)) {
    setPageKey(props.resetPageKey);
    if (rawState.pagination.pageIndex !== 0)
      set("pagination", (p) => ({ ...p, pageIndex: 0 }));
  }

  const data = useGridData<AnyRow>({
    columns,
    rows: props.rows,
    rowCount: props.rowCount,
    rowCountCapped: props.rowCountCapped,
    dataSource: props.dataSource,
    paginationMode,
    loading: props.loading,
    error: props.error,
    state,
    onRequestChange: props.onRequestChange,
    onPageLoad: props.onPageLoad as ((page: GridPage<AnyRow>) => void) | undefined,
    onRefresh: props.onRefresh,
    text,
    locale: props.locale,
  });

  const defs = useMemo(
    () =>
      buildColumnDefs(columns, {
        checkboxSelection: flags.checkboxSelection,
        detailPanel: flags.detailPanel,
        serverSide,
        enableGrouping: flags.grouping,
      }),
    [
      columns,
      flags.checkboxSelection,
      flags.detailPanel,
      serverSide,
      flags.grouping,
    ],
  );
  const byField = useMemo(
    () => new Map(columns.map((c) => [c.field, c])),
    [columns],
  );

  // One state, so a change to the ticks and to "everything matching" is one pure update.
  // allMatching (server grids): every matching row is selected, including pages never loaded.
  const [selectionState, setSelectionState] = useState({
    rows: NO_SELECTION,
    allMatching: false,
  });
  const { rows: rowSelection, allMatching } = selectionState;
  const setRowSelection = useCallback(
    (update: (old: RowSelectionState) => RowSelectionState) =>
      setSelectionState((s) => {
        const rows = update(s.rows);
        return rows === s.rows ? s : { ...s, rows };
      }),
    [],
  );
  const setAllMatching = useCallback(
    (value: boolean) =>
      setSelectionState((s) => (s.allMatching === value ? s : { ...s, allMatching: value })),
    [],
  );
  // It describes the current question, so it can't outlive it (paging isn't a new question).
  const question = JSON.stringify([state.filters, state.search, props.resetPageKey ?? null]);
  const [askedWith, setAskedWith] = useState(question);
  if (question !== askedWith) {
    setAskedWith(question);
    if (allMatching) setAllMatching(false);
  }
  // Applied to the latest selection (several changes in one event all count).
  const onRowSelectionChange = (u: Updater<RowSelectionState>) =>
    setSelectionState((s) => {
      const rows = functionalUpdate(u, s.rows);
      // Unticking a row means the selection is no longer "everything".
      const unticked = Object.keys(s.rows).some((id) => s.rows[id] && !rows[id]);
      return { rows, allMatching: s.allMatching && !unticked };
    });
  // Row callbacks must keep their identity: TanStack rebuilds rows (and resets expansion)
  // when getRowId changes, and apps usually pass inline arrows. Read the latest props instead.
  const latest = useRef(props);
  useEffect(() => {
    latest.current = props;
  });
  const hasDetail = flags.detailPanel;
  const getRowId = useCallback(
    (row: AnyRow) => latest.current.getRowId(row as T),
    [],
  );
  const enableRowSelection = useCallback(
    (row: GridRow) =>
      !row.getIsGrouped() &&
      (latest.current.isRowSelectable?.(row.original as T) ?? true),
    [],
  );
  const getRowCanExpand = useCallback(
    (row: GridRow) => (row.getIsGrouped() ? row.subRows.length > 0 : hasDetail),
    [hasDetail],
  );

  const table = useTable({
    features: gridFeatures,
    columns: defs,
    data: data.rows as AnyRow[],
    getRowId,
    state: {
      sorting: state.sorting,
      columnVisibility: state.columnVisibility,
      columnOrder: state.columnOrder,
      columnPinning: state.columnPinning,
      columnSizing: state.columnSizing,
      grouping: flags.grouping ? state.grouping : [],
      pagination: state.pagination,
      rowSelection,
    },
    onSortingChange: (u) => set("sorting", u),
    onColumnVisibilityChange: (u) => set("columnVisibility", u),
    onColumnOrderChange: (u) => set("columnOrder", u),
    onColumnPinningChange: (u) =>
      set("columnPinning", (old) => {
        const next = typeof u === "function" ? u(old) : u;
        return { start: next.start ?? [], end: next.end ?? [] };
      }),
    onColumnSizingChange: (u) => set("columnSizing", u),
    onGroupingChange: (u) => set("grouping", u),
    onPaginationChange: (u) => set("pagination", u),
    onRowSelectionChange,

    manualSorting: serverSide,
    // Server grids get pages from the server; infinite grids show every loaded row.
    manualPagination: serverSide || infinite,
    ...(serverSide && { rowCount: data.rowCount }),
    autoResetPageIndex: false,
    // Expanded groups and detail panels stay open while data refreshes.
    autoResetExpanded: false,
    enableMultiSort: true,
    columnResizeMode: "onChange",
    groupedColumnMode: "reorder",
    enableRowSelection,
    getRowCanExpand,
  });

  // autoResetPageIndex is off so a refetch keeps your page; a list that shrank still can't leave
  // you past its end. Client rows: once they're filtered (not while the app loads). Server
  // rows: once the answer for this page is in, without an error.
  const { pageIndex: rawPageIndex, pageSize } = rawState.pagination;
  let rowsBeforePaging: number | null = null;
  if (!infinite) {
    if (!serverSide) {
      if (!props.loading) rowsBeforePaging = table.getPrePaginatedRowModel().rows.length;
    } else if (!data.isFetching && !data.error) rowsBeforePaging = data.rowCount;
  }
  const clamped =
    rowsBeforePaging === null
      ? shownPageIndex
      : clampedPageIndex(rawPageIndex, pageSize, rowsBeforePaging);
  if (clamped === rawPageIndex) {
    if (pageFix !== null && rowsBeforePaging !== null) setPageFix(null);
  } else if (pageFix?.from !== rawPageIndex || pageFix.to !== clamped)
    setPageFix({ from: rawPageIndex, to: clamped });
  // Report each correction once; the app decides whether to take it (a controlled value it
  // ignores is still shown corrected, without asking again on every render).
  const reportedFix = useRef<string | null>(null);
  useEffect(() => {
    if (shownPageIndex === rawPageIndex) {
      reportedFix.current = null;
      return;
    }
    const key = `${rawPageIndex}>${shownPageIndex}`;
    if (reportedFix.current === key) return;
    reportedFix.current = key;
    set("pagination", (p) => ({ ...p, pageIndex: shownPageIndex }));
  }, [shownPageIndex, rawPageIndex, set]);

  // Client grids: ids of rows the app no longer has at all are dropped (bulk actions must not
  // act on rows that are gone). Rows hidden by filters or search still exist and stay selected.
  // Server grids can't know which rows exist beyond the loaded page, so they keep every id.
  const clientRows = serverSide ? undefined : props.rows;
  /* oxlint-disable react-hooks/exhaustive-deps, react/memo-dependencies */
  const existingIds = useMemo(
    () =>
      clientRows ? new Set(clientRows.map((row) => latest.current.getRowId(row))) : null,
    [clientRows],
  );
  /* oxlint-enable react-hooks/exhaustive-deps, react/memo-dependencies */
  useEffect(() => {
    if (!existingIds) return;
    setRowSelection((old) => {
      const gone = Object.keys(old).filter((id) => !existingIds.has(id));
      if (gone.length === 0) return old;
      const next = { ...old };
      for (const id of gone) delete next[id];
      return next;
    });
  }, [existingIds]);

  // Tell the app about selection changes: only when the selection's content changes, never
  // because the app passed a new `rows` array or inline columns (that would re-fire the app's
  // callback, which often sets state, on every render).
  const selectedIds = useStableArray(
    Object.keys(rowSelection).filter(
      (id) => rowSelection[id] && (!existingIds || existingIds.has(id)),
    ),
  );
  const loadedSelected = useStableArray(
    useMemo(() => {
      if (selectedIds.length === 0) return NO_ROWS;
      const byId = new Map(data.rows.map((row) => [latest.current.getRowId(row as T), row]));
      return selectedIds.flatMap((id) => (byId.has(id) ? [byId.get(id)!] : []));
    }, [data.rows, selectedIds]),
  );
  // Each page that arrives while everything is selected arrives ticked.
  useEffect(() => {
    if (!allMatching) return;
    setRowSelection((old) => {
      let next = old;
      for (const row of data.rows) {
        const id = latest.current.getRowId(row as T);
        if (next[id]) continue;
        if (next === old) next = { ...old };
        next[id] = true;
      }
      return next;
    });
  }, [allMatching, data.rows]);

  const matchingCount = allMatching ? data.rowCount : selectedIds.length;
  const selection = useMemo<GridSelection<AnyRow>>(
    () => ({
      ids: selectedIds,
      rows: loadedSelected,
      clear: () => setSelectionState({ rows: NO_SELECTION, allMatching: false }),
      allMatching,
      matchingCount,
    }),
    [selectedIds, loadedSelected, allMatching, matchingCount],
  );

  const canSelectAll =
    selectedIds.length > 0 &&
    !allMatching &&
    (serverSide
      ? Boolean(props.selectAllMatching) && data.rowCount > selectedIds.length
      : !table.getIsAllRowsSelected());
  const selectAll = () => {
    if (serverSide) setAllMatching(true);
    else table.toggleAllRowsSelected(true);
  };
  useEffect(() => {
    latest.current.onSelectionChange?.(selection as GridSelection<T>);
  }, [selection]);

  const editing = useCellEditing({
    onCellEdit: props.onCellEdit,
    rows: data.rows,
    getRowId,
    columns,
    saveFailed: text.saveFailed,
  });
  const views = useSavedViews(props.stateKey);

  return {
    table,
    props: props as DataGridProps<AnyRow>,
    columns,
    byField,
    flags,
    grid,
    data,
    serverSide,
    infinite,
    pageSizeOptions,
    rowHeight: ROW_HEIGHTS[state.density],
    editing,
    views,
    text,
    locale: props.locale,
    selection,
    canSelectAll,
    selectAll,
  };
}

const NO_SELECTION: RowSelectionState = {};
const NO_ROWS: AnyRow[] = [];

/** The previous array while the elements are the same (by identity). */
function useStableArray<V>(next: V[]): V[] {
  const previous = useRef(next);
  const stable =
    previous.current === next ||
    (previous.current.length === next.length &&
      previous.current.every((v, i) => Object.is(v, next[i])))
      ? previous.current
      : next;
  useEffect(() => {
    previous.current = stable;
  });
  return stable;
}

/** `state` with another page index, kept by value so it doesn't change every render. */
function useStateWithPage(state: GridState, pageIndex: number): GridState {
  const fixed = useRef<{ from: GridState; pageIndex: number; value: GridState } | null>(null);
  if (state.pagination.pageIndex === pageIndex) return state;
  const cached = fixed.current;
  if (cached && cached.from === state && cached.pageIndex === pageIndex) return cached.value;
  const value = { ...state, pagination: { ...state.pagination, pageIndex } };
  fixed.current = { from: state, pageIndex, value };
  return value;
}
