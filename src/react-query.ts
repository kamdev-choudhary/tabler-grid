/**
 * `tablergrid/react-query`: optional helper for apps that load data with TanStack Query.
 * The grid itself needs no data library; this hook connects a server grid to a query, so
 * pages share the app's cache and `invalidateQueries` refreshes the grid.
 *
 *   const { gridProps } = useGridQuery({
 *     queryKey: ["shipments"],
 *     queryFn: (request, signal) => api.shipments(request, signal),
 *   });
 *   <DataGrid {...gridProps} columns={columns} getRowId={(s) => s.id} />
 */
import {
  hashKey,
  useQuery,
  type QueryKey,
  type UseQueryOptions,
  type UseQueryResult,
} from "@tanstack/react-query";
import { useCallback, useState } from "react";
import type { GridPage, GridRequest } from "./datagrid/contract.ts";

const NO_ROWS: never[] = [];

export type UseGridQueryOptions<TRow> = Omit<
  UseQueryOptions<GridPage<TRow>, Error, GridPage<TRow>, QueryKey>,
  "queryKey" | "queryFn" | "enabled"
> & {
  /** The base key. The grid's request is appended, so each page is its own cache entry. */
  queryKey: QueryKey;
  /** Loads one page for the grid's request. */
  queryFn: (request: GridRequest, signal: AbortSignal) => Promise<GridPage<TRow>>;
  /** Default true. */
  enabled?: boolean;
};

/** The DataGrid props for a server grid driven by this query. */
export type GridQueryProps<TRow> = {
  rows: TRow[];
  rowCount: number;
  rowCountCapped: boolean;
  loading: boolean;
  error: unknown;
  onRequestChange: (request: GridRequest) => void;
  onRefresh: () => Promise<unknown>;
};

export function useGridQuery<TRow>({
  queryKey,
  queryFn,
  enabled = true,
  ...options
}: UseGridQueryOptions<TRow>): {
  gridProps: GridQueryProps<TRow>;
  /** The request the grid last asked for, or null before its first render. */
  request: GridRequest | null;
  query: UseQueryResult<GridPage<TRow>, Error>;
} {
  const [request, setRequest] = useState<GridRequest | null>(null);
  const baseHash = hashKey(queryKey);
  const query = useQuery<GridPage<TRow>, Error, GridPage<TRow>, QueryKey>({
    // The previous page stays on screen while the next one loads (no flash of an empty grid),
    // but only for the same base key: after a switch (another tenant, say) the old rows are
    // not this list's rows.
    placeholderData: (previous, previousQuery) =>
      previousQuery && hashKey(previousQuery.queryKey.slice(0, -1)) === baseHash
        ? previous
        : undefined,
    ...options,
    queryKey: [...queryKey, request],
    queryFn: ({ signal }) => queryFn(request!, signal),
    enabled: enabled && request !== null,
  });
  const onRefresh = useCallback(() => query.refetch(), [query.refetch]);

  return {
    gridProps: {
      rows: query.data?.rows ?? NO_ROWS,
      rowCount: query.data?.rowCount ?? 0,
      rowCountCapped: query.data?.rowCountCapped ?? false,
      loading: query.isFetching || request === null,
      error: query.error,
      onRequestChange: setRequest,
      onRefresh,
    },
    request,
    query,
  };
}
