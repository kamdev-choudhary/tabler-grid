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

/** The parameters toListParams sets itself; a filter can't take one of these names. */
const RESERVED = new Set(["page", "perPage", "q", "sort", "dir", "filters"]);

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
  // Unfinished filters (no value yet) are ignored, as everywhere else.
  const items = request.filters.items.filter(isFilterItemComplete);
  if (request.filters.logic === "or" && items.length > 1) dropped.push("OR logic");
  for (const item of items) {
    const name = options?.filterMap?.[item.field] ?? item.field;
    if (RESERVED.has(name)) {
      dropped.push(`${item.field} (its parameter "${name}" is reserved; map it with filterMap)`);
      continue;
    }
    const value = Array.isArray(item.value) && item.value.length === 1 ? item.value[0] : item.value;
    const single =
      (SINGLE_VALUE.has(item.operator) || item.operator === "isAnyOf") &&
      (typeof value === "string" || typeof value === "number" || typeof value === "boolean");
    if (!single) {
      dropped.push(`${item.field} ${item.operator}`);
      continue;
    }
    params[name] = typeof value === "boolean" ? String(value) : value;
  }
  if (dropped.length)
    console.warn(`DataGrid: the endpoint can't apply ${dropped.join(", ")}; ignored.`);

  return params;
}

/**
 * A list response as a grid page. Without `meta.total` the number of matches isn't known:
 * rowCount is then the rows known so far (the pages before this one, when `request` is given,
 * plus this one) and `rowCountUnknown` is set, so nothing takes it for the total.
 */
export function fromListResponse<T>(
  response: ListResponse<T>,
  request?: Pick<GridRequest, "page" | "pageSize">,
): GridPage<T> {
  const total = response.meta?.total;
  if (typeof total === "number") return { rows: response.data, rowCount: total, meta: response.meta };
  const before = request ? request.page * request.pageSize : 0;
  return {
    rows: response.data,
    rowCount: before + response.data.length,
    rowCountUnknown: true,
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
        request,
      ),
  };
}
