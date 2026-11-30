/**
 * The request a server-side grid sends to `fetchRows`: page, sort, filters and search.
 * `toListParams` (./server-adapter.ts) maps it onto simple page/perPage/q/sort/dir params.
 * Zod schemas for servers are in ./schema.ts (`tablergrid/contract`); this file has no dependencies.
 */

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

/** Every operator of every column type. */
export const GRID_ALL_FILTER_OPERATORS = [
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
export const GRID_MAX_FILTERS = 20;
export const GRID_MAX_SORTS = 5;

/** A filter's value: one value, a list (`is any of`), or a pair (`between`). */
export type GridFilterValue =
  | string
  | number
  | boolean
  | null
  | (string | number | null)[];

export type GridFilterItem = {
  /** Client-side identity of the row in the filter panel; ignored by the server. */
  id?: string;
  field: string;
  operator: GridFilterOperator;
  value?: GridFilterValue;
};

export type GridFilterModel = {
  logic: "and" | "or";
  items: GridFilterItem[];
};
export const EMPTY_FILTER_MODEL: GridFilterModel = { logic: "and", items: [] };

export type GridSortItem = { field: string; desc: boolean };

const OPERATOR_SET: ReadonlySet<string> = new Set(GRID_ALL_FILTER_OPERATORS);
const isShortString = (v: unknown, max: number): v is string =>
  typeof v === "string" && v.length <= max;
const isScalar = (v: unknown) =>
  v === null || typeof v === "number" || typeof v === "boolean" || isShortString(v, 500);

function isFilterValue(v: unknown): v is GridFilterValue {
  if (Array.isArray(v))
    return (
      v.length <= 100 &&
      v.every((x) => x === null || typeof x === "number" || isShortString(x, 500))
    );
  return isScalar(v);
}

/**
 * Checks untrusted JSON (a URL, a saved view) against the filter model, the same rules as
 * `gridFilterModelSchema` in `tablergrid/zod` but without zod, so the browser bundle
 * stays small. Returns null when it doesn't match.
 */
export function parseFilterModel(input: unknown): GridFilterModel | null {
  if (typeof input !== "object" || input === null || Array.isArray(input)) return null;
  const { logic = "and", items = [] } = input as Record<string, unknown>;
  if (logic !== "and" && logic !== "or") return null;
  if (!Array.isArray(items) || items.length > GRID_MAX_FILTERS) return null;
  const parsed: GridFilterItem[] = [];
  for (const raw of items) {
    if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return null;
    const { id, field, operator, value } = raw as Record<string, unknown>;
    if (id !== undefined && !isShortString(id, 64)) return null;
    if (!isShortString(field, 64) || field.length === 0) return null;
    if (typeof operator !== "string" || !OPERATOR_SET.has(operator)) return null;
    if (value !== undefined && !isFilterValue(value)) return null;
    const item: GridFilterItem = { field, operator: operator as GridFilterOperator };
    if (id !== undefined) item.id = id;
    if (value !== undefined) item.value = value;
    parsed.push(item);
  }
  return { logic, items: parsed };
}

/** The decoded request a list endpoint works with. */
export type GridRequest = {
  page: number;
  pageSize: number;
  sort: GridSortItem[];
  filters: GridFilterModel;
  search: string;
};

/**
 * Turns a request into query-string parameters (what gridRequestSchema reads back). Sort is
 * written as `field:dir,field:dir`, so a sortable field name must not contain "," or ":"
 * (gridRequestSchema refuses such a sort rather than misreading it).
 */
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

/**
 * Server grids count matching rows only up to this many, so a big table (email log, audit log)
 * isn't counted in full on every page; beyond it the grid says "10,000+" and filters narrow it.
 * Also the deepest a grid can page, and the most rows an export takes.
 */
export const GRID_COUNT_LIMIT = 10_000;

/** One page of a server-side grid. */
export type GridPage<TRow> = {
  rows: TRow[];
  /** Rows matching the filters and search, across all pages (at most GRID_COUNT_LIMIT). */
  rowCount: number;
  /** More than GRID_COUNT_LIMIT rows match; rowCount is then GRID_COUNT_LIMIT. */
  rowCountCapped?: boolean;
  /**
   * The endpoint didn't report a total (for example a list endpoint without `meta.total`).
   * rowCount is then only the rows known so far: a lower bound, not the number of matches.
   */
  rowCountUnknown?: boolean;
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

/** An empty cell or filter value: null, undefined, or text that is only whitespace. */
export const isBlankValue = (v: unknown): boolean =>
  v === null || v === undefined || (typeof v === "string" && v.trim() === "");

/**
 * Local calendar day "YYYY-MM-DD" of a date value, or null. A "YYYY-MM-DD" string is taken as
 * it is, but only when that day exists ("2026-02-30" and "2026-13-45" are null).
 */
export function toDayKey(value: unknown): string | null {
  if (isBlankValue(value)) return null;
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [y, m, d] = value.split("-").map(Number) as [number, number, number];
    // A round trip through a UTC date: an impossible day rolls over and no longer matches.
    const check = new Date(0);
    check.setUTCFullYear(y, m - 1, d);
    return check.getUTCFullYear() === y &&
      check.getUTCMonth() === m - 1 &&
      check.getUTCDate() === d
      ? value
      : null;
  }
  const date =
    value instanceof Date ? value : new Date(value as string | number);
  if (Number.isNaN(date.getTime())) return null;
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** A finite number from a cell or filter value; blank or unparsable gives null. */
export const toFilterNumber = (v: unknown): number | null => {
  if (isBlankValue(v)) return null;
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
    return isBlankValue(value) || (Array.isArray(value) && value.length === 0);
  if (operator === "isNotEmpty")
    return !(isBlankValue(value) || (Array.isArray(value) && value.length === 0));

  switch (type) {
    case "number": {
      const n = toFilterNumber(value);
      if (operator === "between") {
        const [from, to] = (item.value as [unknown, unknown]).map(toFilterNumber);
        return (
          n !== null && (from == null || n >= from) && (to == null || n <= to)
        );
      }
      const target = toFilterNumber(item.value);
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
      const v = isBlankValue(value) ? null : String(value);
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
      const text = isBlankValue(value) ? "" : String(value).toLocaleLowerCase();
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
