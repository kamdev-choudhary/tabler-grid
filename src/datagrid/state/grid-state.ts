/** Default grid state from the columns, and cleaning state that came from a URL or saved view. */
import { EMPTY_FILTER_MODEL, gridFilterModelSchema } from "../contract.ts";
import { DETAIL_COLUMN, SELECT_COLUMN } from "../core/features.ts";
import type { GridColumn } from "../types/column.ts";
import type { GridDensity, GridState } from "../types/grid.ts";

export const DEFAULT_PAGE_SIZE_OPTIONS = [25, 50, 100];
const DENSITIES: ReadonlySet<string> = new Set<GridDensity>([
  "compact",
  "standard",
  "comfortable",
]);

/** Row heights in pixels per density. */
export const ROW_HEIGHTS: Record<GridDensity, number> = {
  compact: 32,
  standard: 40,
  comfortable: 52,
};

export function defaultGridState<T>(
  columns: readonly GridColumn<T>[],
  options: {
    pageSize: number;
    checkboxSelection: boolean;
    detailPanel: boolean;
  },
): GridState {
  return {
    sorting: [],
    filters: EMPTY_FILTER_MODEL,
    search: "",
    columnVisibility: Object.fromEntries(
      columns.filter((c) => c.hidden).map((c) => [c.field, false]),
    ),
    columnOrder: [],
    columnPinning: {
      // The grid's own columns always stay at the start edge.
      start: [
        ...(options.detailPanel ? [DETAIL_COLUMN] : []),
        ...(options.checkboxSelection ? [SELECT_COLUMN] : []),
        ...columns.filter((c) => c.pinned === "start").map((c) => c.field),
      ],
      end: columns.filter((c) => c.pinned === "end").map((c) => c.field),
    },
    columnSizing: {},
    grouping: [],
    pagination: { pageIndex: 0, pageSize: options.pageSize },
    density: "standard",
  };
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/**
 * Merges a partial state from an untrusted place (URL, saved view written by an older
 * version) over `base`, dropping anything malformed or about columns that no longer exist.
 */
export function mergeGridState<T>(
  base: GridState,
  partial: unknown,
  columns: readonly GridColumn<T>[],
  pageSizeOptions: number[],
): GridState {
  if (!isRecord(partial)) return base;
  const fields = new Set(columns.map((c) => c.field));
  const known = (id: unknown): id is string =>
    typeof id === "string" && fields.has(id);
  const next: GridState = { ...base };

  if (Array.isArray(partial.sorting))
    next.sorting = partial.sorting
      .filter(
        (s): s is { id: string; desc: boolean } => isRecord(s) && known(s.id),
      )
      .map((s) => ({ id: s.id, desc: s.desc === true }));
  if (partial.filters !== undefined) {
    const parsed = gridFilterModelSchema.safeParse(partial.filters);
    if (parsed.success)
      next.filters = {
        ...parsed.data,
        items: parsed.data.items.filter((i) => fields.has(i.field)),
      };
  }
  if (typeof partial.search === "string")
    next.search = partial.search.slice(0, 200);
  if (isRecord(partial.columnVisibility))
    next.columnVisibility = Object.fromEntries(
      Object.entries(partial.columnVisibility).filter(
        ([id, v]) => fields.has(id) && typeof v === "boolean",
      ),
    ) as Record<string, boolean>;
  if (Array.isArray(partial.columnOrder))
    next.columnOrder = partial.columnOrder.filter(known);
  if (isRecord(partial.columnPinning)) {
    const { start, end } = partial.columnPinning;
    // The grid's own columns, then columns fixed at the start (pinned there and not pinnable,
    // like a row's ⋯ menu): a view saved before they were fixed can't move them.
    const fixed = columns
      .filter((c) => c.pinned === "start" && c.pinnable === false)
      .map((c) => c.field);
    const own = [
      ...base.columnPinning.start.filter((id) => !fields.has(id)),
      ...fixed,
    ];
    const saved = (list: unknown) =>
      Array.isArray(list)
        ? list.filter((id) => known(id) && !fixed.includes(id))
        : [];
    next.columnPinning = { start: [...own, ...saved(start)], end: saved(end) };
  }
  if (isRecord(partial.columnSizing))
    next.columnSizing = Object.fromEntries(
      Object.entries(partial.columnSizing).filter(
        ([id, v]) => fields.has(id) && typeof v === "number" && v > 0,
      ),
    ) as Record<string, number>;
  if (Array.isArray(partial.grouping))
    next.grouping = partial.grouping.filter(known);
  if (isRecord(partial.pagination)) {
    const { pageIndex, pageSize } = partial.pagination;
    next.pagination = {
      pageIndex:
        typeof pageIndex === "number" && pageIndex >= 0
          ? Math.floor(pageIndex)
          : 0,
      pageSize:
        typeof pageSize === "number" && pageSizeOptions.includes(pageSize)
          ? pageSize
          : base.pagination.pageSize,
    };
  }
  if (typeof partial.density === "string" && DENSITIES.has(partial.density))
    next.density = partial.density as GridDensity;
  return next;
}

/** Only the parts of `state` that differ from `base` (what goes in the URL or a saved view). */
export function diffGridState(
  base: GridState,
  state: GridState,
): Partial<GridState> {
  const diff: Partial<GridState> = {};
  for (const key of Object.keys(state) as (keyof GridState)[]) {
    if (JSON.stringify(state[key]) !== JSON.stringify(base[key]))
      (diff as Record<string, unknown>)[key] = state[key];
  }
  return diff;
}
