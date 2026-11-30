/**
 * Where the rows come from. Three modes, decided by the props:
 *
 * - client (`rows`):                 filter + search here; the table sorts, groups and pages.
 * - server pages (`dataSource`):     one request per page (TanStack Query, previous page kept
 *                                    on screen while the next loads).
 * - server infinite (`dataSource` + paginationMode "infinite"): pages appended as you scroll.
 */
import type { GridPage, GridRequest } from "../contract.ts";
import {
  keepPreviousData,
  useInfiniteQuery,
  useQuery,
} from "@tanstack/react-query";
import { useEffect, useMemo, useRef } from "react";
import { filterRows } from "../core/filtering.ts";
import type { BooleanText } from "../core/locale-text.ts";
import type { GridColumn } from "../types/column.ts";
import type {
  GridPaginationMode,
  GridServerSource,
  GridState,
} from "../types/grid.ts";

const NO_ROWS: readonly never[] = [];
const DEFAULT_STALE_TIME = 30_000;

export type GridData<T> = {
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
};

export function useGridData<T>(options: {
  columns: readonly GridColumn<T>[];
  rows?: readonly T[];
  dataSource?: GridServerSource<T>;
  paginationMode: GridPaginationMode;
  loading?: boolean;
  error?: unknown;
  state: GridState;
  onRequestChange?: (request: GridRequest) => void;
  onPageLoad?: (page: GridPage<T>) => void;
  /** Search matches booleans by the words the grid shows for them. */
  text: BooleanText;
}): GridData<T> {
  const { columns, rows, dataSource, paginationMode, state } = options;
  // The words, not the object: apps often pass localeText inline, a new object each render.
  const { yes, no } = options.text;
  const server = dataSource !== undefined;
  const infinite = server && paginationMode === "infinite";

  const request = useMemo<GridRequest>(
    () => ({
      page: state.pagination.pageIndex,
      pageSize: state.pagination.pageSize,
      sort: state.sorting.map((s) => ({ field: s.id, desc: s.desc })),
      filters: state.filters,
      search: state.search,
    }),
    [state.pagination, state.sorting, state.filters, state.search],
  );

  // --- client ---------------------------------------------------------------------------
  const filtered = useMemo(
    () =>
      server
        ? NO_ROWS
        : filterRows(rows ?? NO_ROWS, columns, state.filters, state.search, { yes, no }),
    [server, rows, columns, state.filters, state.search, yes, no],
  );

  // --- server, one page at a time ------------------------------------------------------------
  const pageQuery = useQuery<GridPage<T>>({
    queryKey: [...(dataSource?.queryKey ?? ["grid"]), "page", request],
    queryFn: ({ signal }) => dataSource!.fetchRows(request, signal),
    enabled: server && !infinite,
    placeholderData: keepPreviousData,
    staleTime: dataSource?.staleTime ?? DEFAULT_STALE_TIME,
  });

  // --- server, infinite -----------------------------------------------------------------------
  const infiniteKey = {
    pageSize: request.pageSize,
    sort: request.sort,
    filters: request.filters,
    search: request.search,
  };
  const infiniteQuery = useInfiniteQuery({
    queryKey: [...(dataSource?.queryKey ?? ["grid"]), "infinite", infiniteKey],
    queryFn: ({ pageParam, signal }) =>
      dataSource!.fetchRows({ ...request, page: pageParam }, signal),
    initialPageParam: 0,
    getNextPageParam: (last: GridPage<T>, pages: GridPage<T>[]) => {
      const loaded = pages.reduce((n, p) => n + p.rows.length, 0);
      return loaded < last.rowCount && last.rows.length > 0
        ? pages.length
        : undefined;
    },
    enabled: infinite,
    staleTime: dataSource?.staleTime ?? DEFAULT_STALE_TIME,
  });
  // Callbacks in a ref: apps pass inline arrows, which mustn't refire the effects.
  const callbacks = useRef(options);
  useEffect(() => {
    callbacks.current = options;
  });
  useEffect(() => {
    if (server) callbacks.current.onRequestChange?.(request);
  }, [server, request]);
  const loadedPage = infinite
    ? infiniteQuery.data?.pages.at(-1)
    : pageQuery.isPlaceholderData
      ? undefined
      : pageQuery.data;
  useEffect(() => {
    if (loadedPage) callbacks.current.onPageLoad?.(loadedPage);
  }, [loadedPage]);

  const infiniteRows = useMemo(
    () => infiniteQuery.data?.pages.flatMap((p) => p.rows) ?? NO_ROWS,
    [infiniteQuery.data],
  );

  if (!server)
    return {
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
      refetch: noop,
      request,
    };

  if (infinite) {
    const pages = infiniteQuery.data?.pages;
    return {
      rows: infiniteRows,
      rowCount: pages?.at(-1)?.rowCount ?? 0,
      rowCountCapped: pages?.at(-1)?.rowCountCapped ?? false,
      totalCount: null,
      isLoading: infiniteQuery.isPending,
      isFetching: infiniteQuery.isFetching,
      error: infiniteQuery.error,
      hasNextPage: infiniteQuery.hasNextPage,
      isFetchingNextPage: infiniteQuery.isFetchingNextPage,
      fetchNextPage: () => {
        if (infiniteQuery.hasNextPage && !infiniteQuery.isFetchingNextPage)
          void infiniteQuery.fetchNextPage();
      },
      refetch: () => void infiniteQuery.refetch(),
      request,
    };
  }

  return {
    rows: pageQuery.data?.rows ?? NO_ROWS,
    rowCount: pageQuery.data?.rowCount ?? 0,
    rowCountCapped: pageQuery.data?.rowCountCapped ?? false,
    totalCount: null,
    isLoading: pageQuery.isPending,
    isFetching: pageQuery.isFetching,
    error: pageQuery.error,
    hasNextPage: false,
    isFetchingNextPage: false,
    fetchNextPage: noop,
    refetch: () => void pageQuery.refetch(),
    request,
  };
}

function noop() {}
