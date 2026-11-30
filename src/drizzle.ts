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
  eq,
  gt,
  gte,
  inArray,
  isNotNull,
  isNull,
  lt,
  lte,
  ne,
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
  isFilterItemComplete,
  toDayKey,
  type GridColumnType,
  type GridFilterItem,
  type GridPage,
  type GridRequest,
  type GridSortItem,
} from "./datagrid/contract.ts";

export { GRID_COUNT_LIMIT };

/** How one grid field maps to the database. */
export type DrizzleGridColumn = {
  /** A table column, or any SQL expression (`sql\`${t.paidAt} is not null\``). */
  column: AnyColumn | SQL;
  /** The grid column's type. It decides which operators are allowed and how they compare. */
  type: GridColumnType;
  /** Included in the search box. Default: true for text columns. Only text columns can be searched. */
  search?: boolean;
  /**
   * The value is never null. Sorting then skips the "empty last" expression, so an index on
   * the column can serve the ORDER BY.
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
  /** Pages ending past this many rows are refused, like exports. Default GRID_COUNT_LIMIT (10,000). */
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

/** `!` escapes LIKE wildcards on every database (a backslash would need doubling on MySQL). */
const likeEscape = (value: string) => value.replace(/[!%_]/g, (c) => `!${c}`);

/** Lower-cased text with null as "", the way client-side grids compare text. */
const textOf = (column: AnyColumn | SQL) => sql`lower(coalesce(${column}, ''))`;
const like = (column: AnyColumn | SQL, pattern: string) =>
  sql`${textOf(column)} like ${pattern} escape '!'`;

const blank = (column: AnyColumn | SQL, type: GridColumnType): SQL =>
  type === "text" || type === "select"
    ? (or(isNull(column), sql`trim(${column}) = ''`) as SQL)
    : isNull(column);

function toNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : null;
}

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
        const [from, to] = (item.value as unknown[]).map(toNumber);
        return and(
          isNotNull(column),
          from === null || from === undefined ? undefined : gte(column, from),
          to === null || to === undefined ? undefined : lte(column, to),
        );
      }
      const target = toNumber(item.value);
      if (target === null) return operator === "neq" ? undefined : sql`false`;
      switch (operator) {
        case "eq":
          return eq(column, target);
        case "neq":
          return orEmpty(ne(column, target));
        case "gt":
          return gt(column, target);
        case "gte":
          return gte(column, target);
        case "lt":
          return lt(column, target);
        case "lte":
          return lte(column, target);
      }
      return undefined;
    }

    case "date": {
      // Days compare as days; instants compare against the instants days start at.
      const timestamp = spec.dateKind === "timestamp";
      const start = (day: string) => (timestamp ? dayStart(day) : day);
      const end = (day: string) => (timestamp ? dayStart(nextDay(day)) : day);
      const onOrAfter = (day: string) => gte(column, start(day));
      const onOrBefore = (day: string) =>
        timestamp ? lt(column, end(day)) : lte(column, day);

      if (operator === "between") {
        const [from, to] = (item.value as unknown[]).map(toDayKey);
        return and(
          isNotNull(column),
          from ? onOrAfter(from) : undefined,
          to ? onOrBefore(to) : undefined,
        );
      }
      const day = toDayKey(item.value);
      if (day === null) return operator === "notOn" ? undefined : sql`false`;
      const on = timestamp
        ? (and(onOrAfter(day), onOrBefore(day)) as SQL)
        : eq(column, day);
      switch (operator) {
        case "on":
          return on;
        case "notOn":
          return orEmpty(not(on));
        case "before":
          return lt(column, start(day));
        case "after":
          return timestamp ? gte(column, end(day)) : gt(column, day);
        case "onOrBefore":
          return onOrBefore(day);
        case "onOrAfter":
          return onOrAfter(day);
      }
      return undefined;
    }

    case "boolean": {
      const wanted = item.value === true || item.value === "true";
      // Empty counts as false, as on the client.
      return wanted ? eq(column, true) : (or(isNull(column), eq(column, false)) as SQL);
    }

    case "select": {
      const list = Array.isArray(item.value) ? item.value.map(String) : [];
      switch (operator) {
        case "is":
          return eq(column, String(item.value));
        case "isNot":
          return orEmpty(ne(column, String(item.value)));
        case "isAnyOf":
          return and(not(blank(column, type)), inArray(column, list));
        case "isNoneOf":
          return orEmpty(notInArray(column, list));
      }
      return undefined;
    }
  }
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
    const searchable = Object.values(options.columns).filter(
      (c) => c.type === "text" && (c.search ?? true),
    );
    const pattern = `%${likeEscape(needle)}%`;
    search = searchable.length ? or(...searchable.map((c) => like(c.column, pattern))) : sql`false`;
  }

  // Sort: empty values last in both directions, as on the client.
  const sort = request.sort.length ? request.sort : (options.defaultSort ?? []);
  const orderBy: SQL[] = [];
  for (const { field, desc: descending } of sort) {
    const spec = lookup(options, field, "sort");
    if (!spec.notNull) orderBy.push(sql`(${spec.column} is null)`);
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
