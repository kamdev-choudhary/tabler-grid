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
import type { DataGridProps, GridSelection } from "../types/grid.ts";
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
  selection: GridSelection<AnyRow>;
  /** "Select all N" is on offer (something is selected, and more rows match than are). */
  canSelectAll: boolean;
  selectAll: () => void;
};

export function useDataGrid<T>(props: DataGridProps<T>): GridContextValue {
  const columns = props.columns as readonly GridColumn<AnyRow>[];
  // A data source, or rows the app pages itself (`rowCount`): sorting, filtering and paging
  // happen on the server.
  const serverSide = gridDataMode(props) !== "client";
  const paginationMode = props.paginationMode ?? "pages";
  const infinite = paginationMode === "infinite";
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

  const grid = useGridState({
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
  const { state, set } = grid;

  // Narrowing from outside the grid (tabs, a page-level select) goes back to the first page.
  // Adjusted during render, so no request goes out for a page the new set doesn't have.
  const [pageKey, setPageKey] = useState(props.resetPageKey);
  if (!Object.is(pageKey, props.resetPageKey)) {
    setPageKey(props.resetPageKey);
    if (state.pagination.pageIndex !== 0)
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

  const [rowSelection, setRowSelection] = useState<RowSelectionState>({});
  // Server grids: every matching row is selected, including pages never loaded.
  const [allMatching, setAllMatching] = useState(false);
  // It describes the current question, so it can't outlive it (paging isn't a new question).
  const question = JSON.stringify([state.filters, state.search, props.resetPageKey ?? null]);
  const [askedWith, setAskedWith] = useState(question);
  if (question !== askedWith) {
    setAskedWith(question);
    if (allMatching) setAllMatching(false);
  }
  const onRowSelectionChange = (u: Updater<RowSelectionState>) => {
    const next = functionalUpdate(u, rowSelection);
    // Unticking a row means the selection is no longer "everything".
    if (allMatching && Object.keys(rowSelection).some((id) => rowSelection[id] && !next[id]))
      setAllMatching(false);
    setRowSelection(next);
  };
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

  // autoResetPageIndex is off so a refetch keeps your page; a list that shrank still can't leave you past its end.
  if (!serverSide && !infinite && !props.loading) {
    const { pageIndex, pageSize } = state.pagination;
    const clamped = clampedPageIndex(pageIndex, pageSize, table.getPrePaginatedRowModel().rows.length);
    if (clamped !== pageIndex) set("pagination", (p) => ({ ...p, pageIndex: clamped }));
  }

  // Tell the app about selection changes.
  const selectedIds = useMemo(
    () => Object.keys(rowSelection).filter((id) => rowSelection[id]),
    [rowSelection],
  );
  const rowIdOf = props.getRowId;
  // getRowId is usually a new inline arrow each render; ids only change with the rows, and a new
  // selection every render would re-fire the app's selection callback.
  /* oxlint-disable react-hooks/exhaustive-deps, react/memo-dependencies */
  const loadedSelected = useMemo(() => {
    const byId = new Map(data.rows.map((row) => [rowIdOf(row as T), row]));
    return selectedIds.flatMap((id) => (byId.has(id) ? [byId.get(id)] : []));
  }, [data.rows, selectedIds]);
  /* oxlint-enable react-hooks/exhaustive-deps, react/memo-dependencies */
  // Each page that arrives while everything is selected arrives ticked.
  useEffect(() => {
    if (!allMatching) return;
    setRowSelection((old) => {
      const next = { ...old };
      for (const row of data.rows) next[latest.current.getRowId(row as T)] = true;
      return next;
    });
  }, [allMatching, data.rows]);

  const matchingCount = allMatching ? data.rowCount : selectedIds.length;
  const selection = useMemo<GridSelection<AnyRow>>(
    () => ({
      ids: selectedIds,
      rows: loadedSelected,
      clear: () => {
        setAllMatching(false);
        setRowSelection({});
      },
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
    selection,
    canSelectAll,
    selectAll,
  };
}
