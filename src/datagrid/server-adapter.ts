/**
 * Server grids against simple REST list endpoints, which take `page` (1-based), `perPage`, `q`,
 * `sort`/`dir` and one value per filter field, and answer `{ data, meta: { total } }`.
 *
 * The grid's request is richer than that, so a server grid's columns offer only what maps:
 * `filterOperators: SERVER_FILTER_OPERATORS` on filterable columns and `enableFilterLogic={false}`.
 * Anything else is dropped here, with a console warning.
 */
import { isFilterItemComplete, type GridPage, type GridRequest } from "./contract.ts";
import type { GridServerSource } from "./types/grid.ts";

/** What a list endpoint's single-value filters can express. */
export const SERVER_FILTER_OPERATORS = ["is"] as const;

const SINGLE_VALUE = new Set(["is", "equals", "eq", "on"]);

export type ListParams = Record<string, string | number>;

export type ListResponse<T> = { data: T[]; meta?: { total?: number } };

export function toListParams(
  request: GridRequest,
  options?: {
    /** Grid field → the name the endpoint sorts by. */
    sortMap?: Record<string, string>;
    /** Grid field → the query parameter the endpoint filters by. */
    filterMap?: Record<string, string>;
    /** The endpoint takes the whole filter panel as `filters` JSON (every operator, AND/OR). */
    filterModel?: boolean;
  },
): ListParams {
  const params: ListParams = { page: request.page + 1, perPage: request.pageSize };

  const search = request.search.trim();
  if (search) params.q = search;

  const first = request.sort[0];
  if (first) {
    params.sort = options?.sortMap?.[first.field] ?? first.field;
    params.dir = first.desc ? "desc" : "asc";
  }

  if (options?.filterModel) {
    const items = request.filters.items
      .filter(isFilterItemComplete)
      .map(({ field, operator, value }) => ({ field, operator, value }));
    if (items.length) params.filters = JSON.stringify({ logic: request.filters.logic, items });
    return params;
  }

  const dropped: string[] = [];
  if (request.filters.logic === "or" && request.filters.items.length > 1) dropped.push("OR logic");
  for (const item of request.filters.items) {
    const value = Array.isArray(item.value) && item.value.length === 1 ? item.value[0] : item.value;
    const single =
      (SINGLE_VALUE.has(item.operator) || item.operator === "isAnyOf") &&
      (typeof value === "string" || typeof value === "number" || typeof value === "boolean");
    if (!single) {
      if (item.value !== undefined) dropped.push(`${item.field} ${item.operator}`);
      continue;
    }
    params[options?.filterMap?.[item.field] ?? item.field] =
      typeof value === "boolean" ? String(value) : value;
  }
  if (dropped.length)
    console.warn(`DataGrid: the endpoint can't apply ${dropped.join(", ")}; ignored.`);

  return params;
}

export function fromListResponse<T>(response: ListResponse<T>): GridPage<T> {
  return {
    rows: response.data,
    rowCount: response.meta?.total ?? response.data.length,
    meta: response.meta,
  };
}

/**
 * A GridServerSource over a simple REST list endpoint.
 *
 *   dataSource={listSource({
 *     key: tenantId,
 *     fetch: (params, signal) =>
 *       fetch(`/api/contacts?${new URLSearchParams(params as Record<string, string>)}`, { signal }).then((r) => r.json()),
 *   })}
 */
export function listSource<T>(options: {
  /** Change it to drop cached pages and load again (see GridServerSource.key). */
  key?: unknown;
  fetch: (params: ListParams, signal: AbortSignal) => Promise<ListResponse<T>>;
  sortMap?: Record<string, string>;
  filterMap?: Record<string, string>;
  filterModel?: boolean;
  /** The endpoint's perPage maximum. Default 100. */
  maxPageSize?: number;
  staleTime?: number;
}): GridServerSource<T> {
  const { sortMap, filterMap, filterModel } = options;
  return {
    ...(options.key === undefined ? {} : { key: options.key }),
    maxPageSize: options.maxPageSize ?? 100,
    ...(options.staleTime === undefined ? {} : { staleTime: options.staleTime }),
    fetchRows: async (request, signal) =>
      fromListResponse(
        await options.fetch(
          toListParams(request, {
            ...(sortMap ? { sortMap } : {}),
            ...(filterMap ? { filterMap } : {}),
            ...(filterModel ? { filterModel } : {}),
          }),
          signal,
        ),
      ),
  };
}
