/**
 * Where the rows come from. Decided by the props, no data library needed:
 *
 * - client (`rows`):                       filter and search here; the table sorts, groups and
 *                                          pages.
 * - data source (`dataSource`):            the grid loads pages itself (./use-server-data.ts):
 *                                          cached, previous page kept on screen, stale requests
 *                                          aborted. Pages, infinite scroll, or lazy blocks
 *                                          (./use-lazy-blocks.ts).
 * - controlled server (`rows` + `rowCount`): the app loads pages with whatever it likes and
 *                                          passes them in; the grid shows `rows` as they are and
 *                                          says what it needs through `onRequestChange`. In
 *                                          infinite mode `rows` is everything loaded so far, and
 *                                          the grid asks for the next page as people scroll.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { GridPage, GridRequest } from "../contract.ts";
import { filterRows } from "../core/filtering.ts";
import type { BooleanText } from "../core/locale-text.ts";
import type { GridColumn } from "../types/column.ts";
import type { GridPaginationMode, GridServerSource, GridState } from "../types/grid.ts";
import { useLazyBlocks, type GridLazyView } from "./use-lazy-blocks.ts";
import { useServerData } from "./use-server-data.ts";

const NO_ROWS: readonly never[] = [];

export type GridDataMode = "client" | "dataSource" | "controlled";

export type GridData<T> = {
  mode: GridDataMode;
  rows: readonly T[];
  /** Rows matching filters and search (all pages). */
  rowCount: number;
  /** Server grids: more rows match than the server counts (GRID_COUNT_LIMIT); show "N+". */
  rowCountCapped: boolean;
  /** Rows before filtering (client grids). */
  totalCount: number | null;
  /** First load: nothing to show yet. */
  isLoading: boolean;
  /** Any request in flight, including refreshes and page changes. */
  isFetching: boolean;
  error: unknown;
  /** Infinite mode. */
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  fetchNextPage: () => void;
  refetch: () => void;
  /** The request matching the current state (server grids; used by Export all). */
  request: GridRequest;
  /** Lazy mode: `rows` are the loaded rows only, `rowCount` is the whole list's length. */
  lazy?: GridLazyView<T>;
};

/** The data mode for a set of props. */
export function gridDataMode(props: { dataSource?: unknown; rowCount?: number }): GridDataMode {
  if (props.dataSource !== undefined) return "dataSource";
  if (props.rowCount !== undefined) return "controlled";
  return "client";
}

export function useGridData<T>(options: {
  columns: readonly GridColumn<T>[];
  rows?: readonly T[];
  rowCount?: number;
  rowCountCapped?: boolean;
  dataSource?: GridServerSource<T>;
  paginationMode: GridPaginationMode;
  loading?: boolean;
  error?: unknown;
  state: GridState;
  onRequestChange?: (request: GridRequest) => void;
  onPageLoad?: (page: GridPage<T>) => void;
  /** Client and controlled grids: what "Try again" and refresh call. */
  onRefresh?: () => unknown;
  /** Search matches booleans by the words the grid shows for them. */
  text: BooleanText;
  /** Search matches numbers and dates as shown, in this locale. */
  locale?: string;
}): GridData<T> {
  const { columns, rows, dataSource, paginationMode, state } = options;
  // The words, not the object: apps often pass localeText inline, a new object each render.
  const { yes, no } = options.text;
  const { locale } = options;
  const mode = gridDataMode(options);
  // Lazy needs a data source; with rows the app loads, it works like infinite.
  const lazy = paginationMode === "lazy" && mode === "dataSource";
  const infinite = paginationMode === "infinite" || (paginationMode === "lazy" && !lazy);

  // Controlled infinite: the page to ask for next. Starts over when the list changes.
  const listKey = JSON.stringify([
    state.pagination.pageSize,
    state.sorting,
    state.filters,
    state.search,
  ]);
  const [next, setNext] = useState({ listKey, page: 0 });
  // Adjusted during render: a list that comes back (search "zzz", then cleared) starts over at
  // page 0 instead of asking for the page the old list had reached.
  if (mode === "controlled" && infinite && next.listKey !== listKey)
    setNext({ listKey, page: 0 });
  const nextPage = next.listKey === listKey ? next.page : 0;

  // Kept by value: controlled state is usually passed inline (new objects every render), and a
  // new request object would tell the app about the "same" request again on every render.
  const fresh: GridRequest = {
    page: mode === "controlled" && infinite ? nextPage : state.pagination.pageIndex,
    pageSize: state.pagination.pageSize,
    sort: state.sorting.map((s) => ({ field: s.id, desc: s.desc })),
    filters: state.filters,
    search: state.search,
  };
  const requestKey = JSON.stringify(fresh);
  // oxlint-disable-next-line react-hooks/exhaustive-deps -- `fresh` is described by requestKey
  const request = useMemo(() => fresh, [requestKey]);

  // --- client -------------------------------------------------------------------------------
  const filtered = useMemo(
    () =>
      mode === "client"
        ? filterRows(rows ?? NO_ROWS, columns, state.filters, state.search, { yes, no }, locale)
        : NO_ROWS,
    [mode, rows, columns, state.filters, state.search, yes, no, locale],
  );

  // --- data source --------------------------------------------------------------------------
  const server = useServerData<T>({
    source: mode === "dataSource" && !lazy ? dataSource : undefined,
    request,
    infinite,
  });
  const blocks = useLazyBlocks<T>({
    source: lazy ? dataSource : undefined,
    request,
    onPageLoad: (page) => callbacks.current.onPageLoad?.(page),
  });

  // Callbacks in a ref: apps pass inline arrows, which mustn't refire the effects.
  const callbacks = useRef(options);
  useEffect(() => {
    callbacks.current = options;
  });
  // Only when the request's value changes (see `request`).
  useEffect(() => {
    if (mode !== "client") callbacks.current.onRequestChange?.(request);
  }, [mode, request]);
  const loadedPage = server.isPlaceholder ? undefined : server.page;
  useEffect(() => {
    if (loadedPage) callbacks.current.onPageLoad?.(loadedPage);
  }, [loadedPage]);

  // --- controlled server --------------------------------------------------------------------
  const controlledRows = rows ?? NO_ROWS;
  const controlledCount = options.rowCount ?? 0;
  const controlledLoading = Boolean(options.loading);
  const controlledHasNext =
    mode === "controlled" && infinite && controlledRows.length < controlledCount;
  const fetchNextControlled = useCallback(() => {
    if (!controlledHasNext || controlledLoading) return;
    const page = Math.ceil(controlledRows.length / state.pagination.pageSize);
    // Already asked for: no update at all. The body calls this after every render near the
    // end, and even an update that changes nothing renders the grid again (a render loop).
    if (next.listKey === listKey && next.page >= page) return;
    setNext((current) =>
      current.listKey === listKey && current.page >= page ? current : { listKey, page },
    );
  }, [
    controlledHasNext,
    controlledLoading,
    controlledRows.length,
    state.pagination.pageSize,
    listKey,
    next,
  ]);
  // Client and controlled grids can only ask the app to load again.
  const refreshFromApp = useCallback(() => {
    void callbacks.current.onRefresh?.();
  }, []);

  if (mode === "client")
    return {
      mode,
      rows: filtered,
      rowCount: filtered.length,
      rowCountCapped: false,
      totalCount: rows?.length ?? 0,
      isLoading: Boolean(options.loading) && !rows?.length,
      isFetching: Boolean(options.loading),
      error: options.error ?? null,
      hasNextPage: false,
      isFetchingNextPage: false,
      fetchNextPage: noop,
      refetch: refreshFromApp,
      request,
    };

  if (mode === "controlled")
    return {
      mode,
      rows: controlledRows,
      rowCount: controlledCount,
      rowCountCapped: Boolean(options.rowCountCapped),
      totalCount: null,
      isLoading: controlledLoading && controlledRows.length === 0,
      isFetching: controlledLoading,
      error: options.error ?? null,
      hasNextPage: controlledHasNext,
      isFetchingNextPage: infinite && controlledLoading && controlledRows.length > 0,
      fetchNextPage: fetchNextControlled,
      refetch: refreshFromApp,
      request,
    };

  if (lazy)
    return {
      ...blocks,
      mode,
      totalCount: null,
      hasNextPage: false,
      isFetchingNextPage: false,
      fetchNextPage: noop,
      refetch: () => {
        blocks.refetch();
        void callbacks.current.onRefresh?.();
      },
      request,
      lazy: blocks.view,
    };

  return {
    mode,
    rows: server.rows,
    rowCount: server.page?.rowCount ?? 0,
    rowCountCapped: server.page?.rowCountCapped ?? false,
    totalCount: null,
    isLoading: server.isLoading,
    isFetching: server.isFetching,
    error: server.error,
    hasNextPage: server.hasNextPage,
    isFetchingNextPage: server.isFetchingNextPage,
    fetchNextPage: server.fetchNextPage,
    refetch: () => {
      server.refetch();
      void callbacks.current.onRefresh?.();
    },
    request,
  };
}

function noop() {}
