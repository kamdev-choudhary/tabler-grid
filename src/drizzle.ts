/**
 * `tablergrid/drizzle`: applies a grid request (page, sort, filters, search) to a Drizzle query,
 * with the same results as a client-side grid. Works with PostgreSQL, MySQL and SQLite.
 *
 *   const q = gridQuery(request, { columns: { ... }, tieBreaker: shipments.id });
 *   const rows = await db.select().from(shipments)
 *     .where(q.where).orderBy(...q.orderBy).limit(q.limit).offset(q.offset);
 *
 * Only fields in `columns` can be sorted, filtered or searched, and every value is bound as a
 * parameter. A request naming any other field throws a GridQueryError (answer it with a 400).
 */
import {
  and,
  asc,
  desc,
  gte,
  inArray,
  isNotNull,
  isNull,
  lt,
  not,
  notInArray,
  or,
  sql,
  type AnyColumn,
  type SQL,
} from "drizzle-orm";
import {
  GRID_COUNT_LIMIT,
  GRID_FILTER_OPERATORS,
  isBlankValue,
  isFilterItemComplete,
  toDayKey,
  toFilterNumber,
  type GridColumnType,
  type GridFilterItem,
  type GridPage,
  type GridRequest,
  type GridSortItem,
} from "./datagrid/contract.ts";

export { GRID_COUNT_LIMIT };

/** How one grid field maps to the database. */
export type DrizzleGridColumn = {
  /**
   * A table column, or any SQL expression (`sql\`${t.paidAt} is not null\``). Text and select
   * fields compare as text; a table column of another type (an integer key, an enum, a uuid) is
   * cast to text on PostgreSQL automatically. An SQL expression is used as written, so on
   * PostgreSQL cast a non-text expression yourself (`sql\`cast(${t.code} as text)\``).
   */
  column: AnyColumn | SQL;
  /** The grid column's type. It decides which operators are allowed and how they compare. */
  type: GridColumnType;
  /**
   * Included in the search box. Default: true for text columns, false otherwise. Text and select
   * columns can be searched; others ignore it. A select column is searched by its labels when
   * `labels` is given (as the grid searches what it shows), otherwise by its raw value.
   */
  search?: boolean;
  /**
   * Select columns: value → the label the grid shows (the column's `options`), so search
   * matches labels. Values missing here are searched by their raw value.
   */
  labels?: Record<string, string>;
  /**
   * The value is never null (and, for text and select columns, never blank). Sorting then skips
   * the "empty last" expression, so an index on the column can serve the ORDER BY.
   */
  notNull?: boolean;
  /**
   * Date columns only: "day" for a `date` column or "YYYY-MM-DD" text, "timestamp" for an
   * instant. Default "day".
   */
  dateKind?: "day" | "timestamp";
};

export type GridQueryOptions = {
  /** Grid field → database column. Fields not listed here can't be sorted, filtered or searched. */
  columns: Record<string, DrizzleGridColumn>;
  /** Used when the request has no sort. */
  defaultSort?: GridSortItem[];
  /**
   * A unique column (usually the primary key) sorted last, in the first sort's direction, so
   * pages never overlap or skip rows.
   */
  tieBreaker?: AnyColumn | SQL;
  /**
   * Timestamp date columns: the instant a day starts. Default: midnight UTC. For a business in
   * one zone, return midnight there (for example with `@date-fns/tz`).
   */
  dayStart?: (day: string) => Date;
  /**
   * Pages starting at or past this many rows are refused, like exports. Default
   * GRID_COUNT_LIMIT (10,000).
   */
  maxRows?: number;
};

export type GridQuery = {
  /** Filters and search together; undefined when there are none. */
  where: SQL | undefined;
  orderBy: SQL[];
  limit: number;
  offset: number;
};

/** A request the server can't apply: an unknown field, a wrong operator, or a page too far in. */
export class GridQueryError extends Error {
  /** The HTTP status to answer with. */
  readonly status = 400;
  constructor(message: string) {
    super(message);
    this.name = "GridQueryError";
  }
}

const OPERATORS_BY_TYPE: Record<GridColumnType, ReadonlySet<string>> = Object.fromEntries(
  Object.entries(GRID_FILTER_OPERATORS).map(([type, ops]) => [type, new Set<string>(ops)]),
) as unknown as Record<GridColumnType, ReadonlySet<string>>;

// Portable constants (PostgreSQL, MySQL and SQLite all read them; `true`/`false` don't bind
// everywhere). TRUE is used where the client matches every row, so OR logic stays as wide.
const TRUE = sql`1=1`;
const FALSE = sql`1=0`;

type Column = AnyColumn | SQL;

/** `!` escapes LIKE wildcards on every database (a backslash would need doubling on MySQL). */
const likeEscape = (value: string) => value.replace(/[!%_]/g, (c) => `!${c}`);

const PG_TEXT = new Set(["PgText", "PgVarchar", "PgChar"]);

/**
 * The column as text. PostgreSQL has no trim()/lower()/LIKE for integers, enums or uuids, so a
 * PostgreSQL table column of another type is cast; MySQL and SQLite convert on their own (and
 * MySQL has no `cast(… as text)`).
 */
function asText(column: Column): Column {
  const kind = (column as { columnType?: unknown }).columnType;
  return typeof kind === "string" && kind.startsWith("Pg") && !PG_TEXT.has(kind)
    ? sql`cast(${column} as text)`
    : column;
}

/**
 * Empty, as the client sees it: null or only whitespace. One difference remains: SQL trim()
 * strips spaces only, JavaScript's trim() also tabs and line breaks, so a cell of only tabs or
 * newlines is blank on the client but not here.
 */
const blank = (column: Column, type: GridColumnType): SQL =>
  type === "text" || type === "select"
    ? (or(isNull(column), sql`trim(${asText(column)}) = ''`) as SQL)
    : isNull(column);

/** Lower-cased text with empty values as "", the way client-side grids compare text. */
function textOf(column: Column): SQL {
  const text = asText(column);
  return sql`(case when ${blank(column, "text")} then '' else lower(${text}) end)`;
}
const like = (column: Column, pattern: string) =>
  sql`${textOf(column)} like ${pattern} escape '!'`;

type Comparison = "=" | "<>" | ">" | ">=" | "<" | "<=";

/**
 * Compares a number column with a number. The value is bound without the column's encoder; one
 * that fits an integer column is bound as it is, so an index still serves it. A fraction or a
 * number past the 32-bit range would be bound as an integer by PostgreSQL (and fail), so the
 * column is promoted to a decimal first (`col * 1.0`, portable, but without the index).
 */
function compareNumber(column: Column, op: Comparison, n: number): SQL {
  const operator = sql.raw(op);
  return Number.isInteger(n) && Math.abs(n) <= 2_147_483_647
    ? sql`${column} ${operator} ${n}`
    : sql`(${column} * 1.0) ${operator} ${n}`;
}

/**
 * Compares a day column with a "YYYY-MM-DD" day, bound as text without the column's encoder
 * (a `date({ mode: "date" })` column's encoder expects a Date).
 */
const compareDay = (column: Column, op: Comparison, day: string): SQL =>
  sql`${column} ${sql.raw(op)} ${day}`;

/** The day after a "YYYY-MM-DD" day. */
function nextDay(day: string): string {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(Date.UTC(y!, m! - 1, d! + 1)).toISOString().slice(0, 10);
}

const utcMidnight = (day: string) => new Date(`${day}T00:00:00.000Z`);

function filterCondition(
  item: GridFilterItem,
  spec: DrizzleGridColumn,
  dayStart: (day: string) => Date,
): SQL | undefined {
  // Drizzle's operators take an SQL expression wherever they take a column; their overloads
  // just don't accept the union.
  const column = spec.column as AnyColumn;
  const { type } = spec;
  const { operator } = item;

  if (operator === "isEmpty") return blank(column, type);
  if (operator === "isNotEmpty") return not(blank(column, type));
  // "is not" style operators also match empty values, as on the client.
  const orEmpty = (condition: SQL) => or(blank(column, type), condition) as SQL;

  switch (type) {
    case "text": {
      const target = String(item.value ?? "").toLocaleLowerCase();
      const pattern = likeEscape(target);
      switch (operator) {
        case "contains":
          return like(column, `%${pattern}%`);
        case "notContains":
          return not(like(column, `%${pattern}%`));
        case "equals":
          return sql`${textOf(column)} = ${target}`;
        case "notEquals":
          return sql`${textOf(column)} <> ${target}`;
        case "startsWith":
          return like(column, `${pattern}%`);
        case "endsWith":
          return like(column, `%${pattern}`);
      }
      return undefined;
    }

    case "number": {
      if (operator === "between") {
        const [from, to] = (item.value as unknown[]).map(toFilterNumber);
        return and(
          isNotNull(column),
          from == null ? undefined : compareNumber(column, ">=", from),
          to == null ? undefined : compareNumber(column, "<=", to),
        );
      }
      const target = toFilterNumber(item.value);
      if (target === null) return operator === "neq" ? TRUE : FALSE;
      switch (operator) {
        case "eq":
          return compareNumber(column, "=", target);
        case "neq":
          return orEmpty(compareNumber(column, "<>", target));
        case "gt":
          return compareNumber(column, ">", target);
        case "gte":
          return compareNumber(column, ">=", target);
        case "lt":
          return compareNumber(column, "<", target);
        case "lte":
          return compareNumber(column, "<=", target);
      }
      return undefined;
    }

    case "date": {
      // Days compare as days; instants compare against the instants days start at (bound
      // through the column's encoder, which takes a Date).
      const timestamp = spec.dateKind === "timestamp";
      const onOrAfter = (day: string) =>
        timestamp ? gte(column, dayStart(day)) : compareDay(column, ">=", day);
      const onOrBefore = (day: string) =>
        timestamp ? lt(column, dayStart(nextDay(day))) : compareDay(column, "<=", day);

      if (operator === "between") {
        const [from, to] = (item.value as unknown[]).map(toDayKey);
        return and(
          isNotNull(column),
          from ? onOrAfter(from) : undefined,
          to ? onOrBefore(to) : undefined,
        );
      }
      const day = toDayKey(item.value);
      if (day === null) return operator === "notOn" ? TRUE : FALSE;
      const on = timestamp
        ? (and(onOrAfter(day), onOrBefore(day)) as SQL)
        : compareDay(column, "=", day);
      switch (operator) {
        case "on":
          return on;
        case "notOn":
          return orEmpty(not(on));
        case "before":
          return timestamp ? lt(column, dayStart(day)) : compareDay(column, "<", day);
        case "after":
          return timestamp ? gte(column, dayStart(nextDay(day))) : compareDay(column, ">", day);
        case "onOrBefore":
          return onOrBefore(day);
        case "onOrAfter":
          return onOrAfter(day);
      }
      return undefined;
    }

    case "boolean": {
      // Empty counts as false, as on the client. `case when` instead of `= true`: a JS boolean
      // doesn't bind on every driver (better-sqlite3), and it also fits SQL expressions.
      const wanted = item.value === true || item.value === "true";
      return sql`(case when ${column} then 1 else 0 end) = ${sql.raw(wanted ? "1" : "0")}`;
    }

    case "select": {
      // Compared as text, as the client compares String(value). A number column's cell is never
      // "02" or " 2" on the client, but MySQL and SQLite would compare such a value as 2: those
      // values can't match, so they are left out before the database sees them.
      const text = asText(column) as AnyColumn;
      const numeric = (column as { dataType?: unknown }).dataType === "number";
      const canMatch = (v: string) => !isBlankValue(v) && (!numeric || String(Number(v)) === v);
      const target = String(item.value);
      const list = (Array.isArray(item.value) ? item.value.map(String) : []).filter(canMatch);
      switch (operator) {
        case "is":
          return canMatch(target) ? sql`${text} = ${target}` : FALSE;
        case "isNot":
          return canMatch(target) ? orEmpty(sql`${text} <> ${target}`) : TRUE;
        case "isAnyOf":
          return list.length ? and(not(blank(column, type)), inArray(text, list)) : FALSE;
        case "isNoneOf":
          return list.length ? orEmpty(notInArray(text, list)) : TRUE;
      }
      return undefined;
    }
  }
}

/** Search on one column, or undefined when it can't match. */
function searchCondition(spec: DrizzleGridColumn, needle: string): SQL | undefined {
  const pattern = `%${likeEscape(needle)}%`;
  if (spec.type !== "select" || !spec.labels) return like(spec.column, pattern);
  // The grid searches what it shows: the label of a value.
  const text = asText(spec.column) as AnyColumn;
  const labelled = Object.keys(spec.labels);
  const hits = labelled.filter((value) =>
    spec.labels![value]!.toLocaleLowerCase().includes(needle),
  );
  return or(
    hits.length ? inArray(text, hits) : undefined,
    labelled.length
      ? and(notInArray(text, labelled), like(spec.column, pattern))
      : like(spec.column, pattern),
  );
}

function lookup(options: GridQueryOptions, field: string, what: string): DrizzleGridColumn {
  const spec = Object.hasOwn(options.columns, field) ? options.columns[field] : undefined;
  if (!spec) throw new GridQueryError(`Can't ${what} by "${field}".`);
  return spec;
}

/** Turns a grid request into WHERE, ORDER BY, LIMIT and OFFSET for a Drizzle query. */
export function gridQuery(request: GridRequest, options: GridQueryOptions): GridQuery {
  const dayStart = options.dayStart ?? utcMidnight;
  const maxRows = options.maxRows ?? GRID_COUNT_LIMIT;

  // Filters
  const conditions: SQL[] = [];
  for (const item of request.filters.items) {
    if (!isFilterItemComplete(item)) continue;
    const spec = lookup(options, item.field, "filter");
    if (!OPERATORS_BY_TYPE[spec.type].has(item.operator))
      throw new GridQueryError(`"${item.operator}" doesn't apply to ${spec.type} field "${item.field}".`);
    const condition = filterCondition(item, spec, dayStart);
    if (condition) conditions.push(condition);
  }
  const filters =
    conditions.length === 0
      ? undefined
      : request.filters.logic === "or"
        ? or(...conditions)
        : and(...conditions);

  // Search
  const needle = request.search.trim().toLocaleLowerCase();
  let search: SQL | undefined;
  if (needle) {
    const searchable = Object.values(options.columns).filter((c) =>
      c.type === "text" ? (c.search ?? true) : c.type === "select" && c.search === true,
    );
    search = or(...searchable.map((c) => searchCondition(c, needle))) ?? FALSE;
  }

  // Sort: empty values (null, and blank text) last in both directions, as on the client.
  const sort = request.sort.length ? request.sort : (options.defaultSort ?? []);
  const orderBy: SQL[] = [];
  for (const { field, desc: descending } of sort) {
    const spec = lookup(options, field, "sort");
    if (!spec.notNull) orderBy.push(sql`(${blank(spec.column, spec.type)})`);
    orderBy.push(descending ? desc(spec.column) : asc(spec.column));
  }
  if (options.tieBreaker)
    orderBy.push(sort[0]?.desc ? desc(options.tieBreaker) : asc(options.tieBreaker));

  // Page
  const offset = request.page * request.pageSize;
  if (offset >= maxRows)
    throw new GridQueryError(
      `Pages past ${maxRows.toLocaleString("en-US")} rows aren't available. Narrow the list with filters or search.`,
    );

  return {
    where: and(filters, search),
    orderBy,
    limit: request.pageSize,
    offset,
  };
}

/**
 * Builds the response from a page of rows and a count of matches. Count with a subquery limited
 * to GRID_COUNT_LIMIT + 1 rows so big tables stay fast; a count above the limit is reported as
 * "10,000+".
 */
export function toGridPage<TRow>(rows: TRow[], matchCount: number, meta?: unknown): GridPage<TRow> {
  const page: GridPage<TRow> = {
    rows,
    rowCount: Math.min(matchCount, GRID_COUNT_LIMIT),
  };
  if (matchCount > GRID_COUNT_LIMIT) page.rowCountCapped = true;
  if (meta !== undefined) page.meta = meta;
  return page;
}
