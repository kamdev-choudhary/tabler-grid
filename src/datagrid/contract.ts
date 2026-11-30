/**
 * The request a server-side grid sends to `fetchRows`: page, sort, filters and search.
 * `toListParams` (./server-adapter.ts) maps it onto the API's page/perPage/q/sort/dir params.
 */
import { z } from "zod";

// ---------------------------------------------------------------------------------------------
// Column types and filter operators
// ---------------------------------------------------------------------------------------------

export const GRID_COLUMN_TYPES = [
  "text",
  "number",
  "date",
  "select",
  "boolean",
] as const;
export type GridColumnType = (typeof GRID_COLUMN_TYPES)[number];

/** Which operators each column type offers, in menu order. The first is the default. */
export const GRID_FILTER_OPERATORS = {
  text: [
    "contains",
    "notContains",
    "equals",
    "notEquals",
    "startsWith",
    "endsWith",
    "isEmpty",
    "isNotEmpty",
  ],
  number: [
    "eq",
    "neq",
    "gt",
    "gte",
    "lt",
    "lte",
    "between",
    "isEmpty",
    "isNotEmpty",
  ],
  date: [
    "on",
    "notOn",
    "before",
    "after",
    "onOrBefore",
    "onOrAfter",
    "between",
    "isEmpty",
    "isNotEmpty",
  ],
  select: ["is", "isNot", "isAnyOf", "isNoneOf", "isEmpty", "isNotEmpty"],
  boolean: ["is"],
} as const satisfies Record<GridColumnType, readonly string[]>;

export type GridFilterOperator =
  (typeof GRID_FILTER_OPERATORS)[GridColumnType][number];

const ALL_OPERATORS = [
  ...new Set(Object.values(GRID_FILTER_OPERATORS).flat()),
] as [GridFilterOperator, ...GridFilterOperator[]];

/** What people see in the operator menu. */
export const GRID_OPERATOR_LABELS: Record<GridFilterOperator, string> = {
  contains: "contains",
  notContains: "does not contain",
  equals: "equals",
  notEquals: "does not equal",
  startsWith: "starts with",
  endsWith: "ends with",
  isEmpty: "is empty",
  isNotEmpty: "is not empty",
  eq: "=",
  neq: "≠",
  gt: ">",
  gte: "≥",
  lt: "<",
  lte: "≤",
  between: "between",
  on: "is on",
  notOn: "is not on",
  before: "is before",
  after: "is after",
  onOrBefore: "is on or before",
  onOrAfter: "is on or after",
  is: "is",
  isNot: "is not",
  isAnyOf: "is any of",
  isNoneOf: "is none of",
};

/** Operators that take no value. */
export const GRID_VALUELESS_OPERATORS: ReadonlySet<GridFilterOperator> =
  new Set(["isEmpty", "isNotEmpty"]);
/** Operators whose value is a [from, to] pair. */
export const GRID_RANGE_OPERATORS: ReadonlySet<GridFilterOperator> = new Set([
  "between",
]);
/** Operators whose value is a list. */
export const GRID_LIST_OPERATORS: ReadonlySet<GridFilterOperator> = new Set([
  "isAnyOf",
  "isNoneOf",
]);

// ---------------------------------------------------------------------------------------------
// Request (what the grid sends) and response
// ---------------------------------------------------------------------------------------------

export const GRID_MAX_PAGE_SIZE = 500;
/**
 * The biggest page a business user gets without the list's export permission (the grid's page
 * sizes stop here). Bigger pages are how export downloads a whole list.
 */
export const GRID_PAGE_SIZE_WITHOUT_EXPORT = 100;
const MAX_FILTERS = 20;
const MAX_SORTS = 5;

const filterValue = z.union([
  z.string().max(500),
  z.number(),
  z.boolean(),
  z.null(),
  z.array(z.union([z.string().max(500), z.number(), z.null()])).max(100),
]);

export const gridFilterItemSchema = z.object({
  /** Client-side identity of the row in the filter panel; ignored by the server. */
  id: z.string().max(64).optional(),
  field: z.string().min(1).max(64),
  operator: z.enum(ALL_OPERATORS),
  value: filterValue.optional(),
});
export type GridFilterItem = z.infer<typeof gridFilterItemSchema>;

export const gridFilterModelSchema = z.object({
  logic: z.enum(["and", "or"]).default("and"),
  items: z.array(gridFilterItemSchema).max(MAX_FILTERS).default([]),
});
export type GridFilterModel = z.infer<typeof gridFilterModelSchema>;
export const EMPTY_FILTER_MODEL: GridFilterModel = { logic: "and", items: [] };

export const gridSortItemSchema = z.object({
  field: z.string().min(1).max(64),
  desc: z.boolean(),
});
export type GridSortItem = z.infer<typeof gridSortItemSchema>;

/** The decoded request a list endpoint works with. */
export type GridRequest = {
  page: number;
  pageSize: number;
  sort: GridSortItem[];
  filters: GridFilterModel;
  search: string;
  /**
   * The zone date filters on instants compare days in: the business's (set by the API's
   * parseGrid, never taken from the query string). Left out: DEFAULT_TIME_ZONE.
   */
  timeZone?: string;
};

/**
 * Parses the grid's query string (see the file header). Use it in a controller:
 * `const grid = gridRequestSchema.parse(request.query)`.
 */
export const gridRequestSchema = z
  .object({
    page: z.coerce.number().int().min(0).max(1_000_000).default(0),
    pageSize: z.coerce
      .number()
      .int()
      .min(1)
      .max(GRID_MAX_PAGE_SIZE)
      .default(25),
    sort: z
      .string()
      .max(500)
      .optional()
      .transform((value, ctx): GridSortItem[] => {
        if (!value) return [];
        const items = value.split(",").map((part) => {
          const [field = "", dir = "asc"] = part.split(":");
          return { field, desc: dir === "desc", dir };
        });
        if (
          items.length > MAX_SORTS ||
          items.some((i) => !i.field || (i.dir !== "asc" && i.dir !== "desc"))
        ) {
          ctx.addIssue({
            code: "custom",
            message: "Sort must look like field:asc,field:desc.",
          });
          return z.NEVER;
        }
        return items.map(({ field, desc }) => ({ field, desc }));
      }),
    filters: z
      .string()
      .max(10_000)
      .optional()
      .transform((value, ctx): GridFilterModel => {
        if (!value) return EMPTY_FILTER_MODEL;
        let json: unknown;
        try {
          json = JSON.parse(value);
        } catch {
          ctx.addIssue({ code: "custom", message: "Filters must be JSON." });
          return z.NEVER;
        }
        const parsed = gridFilterModelSchema.safeParse(json);
        if (!parsed.success) {
          ctx.addIssue({ code: "custom", message: "Filters are not valid." });
          return z.NEVER;
        }
        return parsed.data;
      }),
    search: z.string().trim().max(200).default(""),
  })
  .transform((v): GridRequest => v);

/** Turns a request into query-string parameters (what gridRequestSchema reads back). */
export function encodeGridRequest(
  request: GridRequest,
): Record<string, string> {
  const params: Record<string, string> = {
    page: String(request.page),
    pageSize: String(request.pageSize),
  };
  if (request.sort.length)
    params.sort = request.sort
      .map((s) => `${s.field}:${s.desc ? "desc" : "asc"}`)
      .join(",");
  const items = request.filters.items
    .filter(isFilterItemComplete)
    .map(({ field, operator, value }) => ({ field, operator, value }));
  if (items.length)
    params.filters = JSON.stringify({ logic: request.filters.logic, items });
  if (request.search) params.search = request.search;
  return params;
}

/** One page of a server-side grid. */
/**
 * Server grids count matching rows only up to this many, so a big table (email log, audit log)
 * isn't counted in full on every page; beyond it the grid says "10,000+" and filters narrow it.
 * Also the deepest a grid can page, and the most rows an export takes.
 */
export const GRID_COUNT_LIMIT = 10_000;

export type GridPage<TRow> = {
  rows: TRow[];
  /** Rows matching the filters and search, across all pages (at most GRID_COUNT_LIMIT). */
  rowCount: number;
  /** More than GRID_COUNT_LIMIT rows match; rowCount is then GRID_COUNT_LIMIT. */
  rowCountCapped?: boolean;
  /** Whatever else the endpoint returned alongside the rows (counts, facets); handed to `onPageLoad`. */
  meta?: unknown;
};

// ---------------------------------------------------------------------------------------------
// Evaluating filters (client-side grids; servers translate them to SQL instead)
// ---------------------------------------------------------------------------------------------

/** A filter still being filled in (no value yet) is ignored rather than matching nothing. */
export function isFilterItemComplete(item: GridFilterItem): boolean {
  if (GRID_VALUELESS_OPERATORS.has(item.operator)) return true;
  const { value } = item;
  if (GRID_RANGE_OPERATORS.has(item.operator))
    return (
      Array.isArray(value) &&
      value.length === 2 &&
      value.some((v) => v !== null && v !== "")
    );
  if (GRID_LIST_OPERATORS.has(item.operator))
    return Array.isArray(value) && value.length > 0;
  return value !== undefined && value !== null && value !== "";
}

const isBlank = (v: unknown) =>
  v === null || v === undefined || (typeof v === "string" && v.trim() === "");

/** Local calendar day "YYYY-MM-DD" of a date value, or null. */
export function toDayKey(value: unknown): string | null {
  if (isBlank(value)) return null;
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value))
    return value;
  const date =
    value instanceof Date ? value : new Date(value as string | number);
  if (Number.isNaN(date.getTime())) return null;
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

const toNumber = (v: unknown) => {
  if (isBlank(v)) return null;
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : null;
};

/** Does one cell value pass one filter item? */
export function matchesFilterItem(
  value: unknown,
  type: GridColumnType,
  item: GridFilterItem,
): boolean {
  const { operator } = item;
  if (operator === "isEmpty")
    return isBlank(value) || (Array.isArray(value) && value.length === 0);
  if (operator === "isNotEmpty")
    return !(isBlank(value) || (Array.isArray(value) && value.length === 0));

  switch (type) {
    case "number": {
      const n = toNumber(value);
      if (operator === "between") {
        const [from, to] = (item.value as [unknown, unknown]).map(toNumber);
        return (
          n !== null && (from == null || n >= from) && (to == null || n <= to)
        );
      }
      const target = toNumber(item.value);
      if (n === null || target === null) return operator === "neq";
      switch (operator) {
        case "eq":
          return n === target;
        case "neq":
          return n !== target;
        case "gt":
          return n > target;
        case "gte":
          return n >= target;
        case "lt":
          return n < target;
        case "lte":
          return n <= target;
        default:
          return true;
      }
    }
    case "date": {
      const day = toDayKey(value);
      if (operator === "between") {
        const [from, to] = (item.value as [unknown, unknown]).map(toDayKey);
        return day !== null && (!from || day >= from) && (!to || day <= to);
      }
      const target = toDayKey(item.value);
      if (day === null || target === null) return operator === "notOn";
      switch (operator) {
        case "on":
          return day === target;
        case "notOn":
          return day !== target;
        case "before":
          return day < target;
        case "after":
          return day > target;
        case "onOrBefore":
          return day <= target;
        case "onOrAfter":
          return day >= target;
        default:
          return true;
      }
    }
    case "boolean":
      return Boolean(value) === (item.value === true || item.value === "true");
    case "select": {
      const v = isBlank(value) ? null : String(value);
      const list = Array.isArray(item.value) ? item.value.map(String) : [];
      switch (operator) {
        case "is":
          return v === String(item.value);
        case "isNot":
          return v !== String(item.value);
        case "isAnyOf":
          return v !== null && list.includes(v);
        case "isNoneOf":
          return v === null || !list.includes(v);
        default:
          return true;
      }
    }
    default: {
      const text = isBlank(value) ? "" : String(value).toLocaleLowerCase();
      const target = String(item.value ?? "").toLocaleLowerCase();
      switch (operator) {
        case "contains":
          return text.includes(target);
        case "notContains":
          return !text.includes(target);
        case "equals":
          return text === target;
        case "notEquals":
          return text !== target;
        case "startsWith":
          return text.startsWith(target);
        case "endsWith":
          return text.endsWith(target);
        default:
          return true;
      }
    }
  }
}

/**
 * Does a row pass the whole filter model? `getValue(field)` returns the row's value for a
 * column, `getType(field)` its type (unknown fields are skipped).
 */
export function matchesFilterModel(
  model: GridFilterModel,
  getValue: (field: string) => unknown,
  getType: (field: string) => GridColumnType | undefined,
): boolean {
  const items = model.items.filter(
    (item) => isFilterItemComplete(item) && getType(item.field),
  );
  if (items.length === 0) return true;
  const test = (item: GridFilterItem) =>
    matchesFilterItem(getValue(item.field), getType(item.field)!, item);
  return model.logic === "or" ? items.some(test) : items.every(test);
}
