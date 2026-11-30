/**
 * The Drizzle adapter against real Postgres (PGlite, in process): for every operator, the rows the
 * database returns must be exactly the rows a client-side grid keeps.
 */
process.env.TZ = "UTC";

import { PGlite } from "@electric-sql/pglite";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { boolean, date, integer, pgEnum, pgTable, text, timestamp } from "drizzle-orm/pg-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  EMPTY_FILTER_MODEL,
  GRID_FILTER_OPERATORS,
  matchesFilterItem,
  type GridColumnType,
  type GridFilterItem,
  type GridRequest,
} from "../src/contract.ts";
import { gridQuery, GridQueryError, toGridPage, type DrizzleGridColumn } from "../src/drizzle.ts";

const priorityEnum = pgEnum("priority", ["low", "high"]);
const shipments = pgTable("shipments", {
  id: text("id").primaryKey(),
  customer: text("customer"),
  status: text("status"),
  weight: integer("weight"),
  shippedOn: date("shipped_on", { mode: "string" }),
  shippedDay: date("shipped_day", { mode: "date" }),
  pickedAt: timestamp("picked_at", { withTimezone: true, mode: "date" }),
  insured: boolean("insured"),
  carrierId: integer("carrier_id"),
  priority: priorityEnum("priority"),
});
type Shipment = typeof shipments.$inferSelect;

const columns: Record<string, DrizzleGridColumn> = {
  customer: { column: shipments.customer, type: "text" },
  status: { column: shipments.status, type: "select" },
  weight: { column: shipments.weight, type: "number" },
  shippedOn: { column: shipments.shippedOn, type: "date" },
  shippedDay: { column: shipments.shippedDay, type: "date" },
  pickedAt: { column: shipments.pickedAt, type: "date", dateKind: "timestamp" },
  insured: { column: shipments.insured, type: "boolean" },
  // An integer foreign key and an enum shown as select columns; an integer column as text.
  carrierId: { column: shipments.carrierId, type: "select" },
  priority: { column: shipments.priority, type: "select" },
  weightText: { column: shipments.weight, type: "text", search: false },
  // A boolean SQL expression rather than a column.
  weighed: { column: sql`${shipments.weight} is not null`, type: "boolean" },
  id: { column: shipments.id, type: "text", notNull: true, search: false },
};

// Deliberately awkward data: nulls, blanks, LIKE wildcards, quotes, mixed case.
const CUSTOMERS = [null, "", "  ", "Acme", "acme corp", "100%_Off", "O'Brien!", "Zeta", "ACME", "  Acme  "];
const STATUSES = [null, "", "booked", "delayed", "delivered"];
function makeRows(): Shipment[] {
  let seed = 7;
  const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const pick = <T>(list: readonly T[]) => list[Math.floor(rand() * list.length)]!;
  return Array.from({ length: 240 }, (_, i) => {
    const day = 1 + Math.floor(rand() * 28);
    const hour = Math.floor(rand() * 24);
    const shipped = rand() < 0.15 ? null : day;
    return {
      id: `S${String(i).padStart(3, "0")}`,
      customer: pick(CUSTOMERS),
      status: pick(STATUSES),
      weight: rand() < 0.15 ? null : Math.floor(rand() * 100) - 10,
      shippedOn: shipped === null ? null : `2026-03-${String(shipped).padStart(2, "0")}`,
      shippedDay: shipped === null ? null : new Date(Date.UTC(2026, 2, shipped)),
      pickedAt: rand() < 0.15 ? null : new Date(Date.UTC(2026, 2, day, hour, 30)),
      insured: rand() < 0.2 ? null : rand() < 0.5,
      carrierId: rand() < 0.2 ? null : 1 + Math.floor(rand() * 3),
      priority: rand() < 0.2 ? null : rand() < 0.5 ? "low" : "high",
    };
  });
}
const ROWS = makeRows();

let client: PGlite;
let db: ReturnType<typeof drizzle>;

beforeAll(async () => {
  client = new PGlite();
  db = drizzle({ client });
  await db.execute(sql`create type priority as enum ('low', 'high')`);
  await db.execute(sql`create table shipments (
    id text primary key, customer text, status text, weight integer,
    shipped_on date, shipped_day date, picked_at timestamptz, insured boolean,
    carrier_id integer, priority priority)`);
  await db.insert(shipments).values(ROWS);
}, 30_000);
afterAll(() => client?.close());

const request = (partial: Partial<GridRequest>): GridRequest => ({
  page: 0,
  pageSize: 500,
  sort: [],
  filters: EMPTY_FILTER_MODEL,
  search: "",
  ...partial,
});

async function ids(r: GridRequest) {
  const q = gridQuery(r, { columns, tieBreaker: shipments.id, maxRows: 10_000 });
  const rows = await db
    .select({ id: shipments.id })
    .from(shipments)
    .where(q.where)
    .orderBy(...q.orderBy)
    .limit(q.limit)
    .offset(q.offset);
  return rows.map((row) => row.id);
}

/** A field's client-side value: what a client grid would hold for the row. */
const cellValue = (row: Shipment, field: string): unknown =>
  field === "weightText" ? row.weight : field === "weighed" ? row.weight !== null : row[field as keyof Shipment];

const clientIds = (field: string, type: GridColumnType, item: GridFilterItem) =>
  ROWS.filter((row) => matchesFilterItem(cellValue(row, field), type, item))
    .map((row) => row.id)
    .sort();

const DAYS = [
  "2026-03-10",
  "2026-03-01",
  // Impossible days match nothing (and "is not on" everything), rather than erroring.
  "2026-02-30",
  "2026-13-45",
  ["2026-03-05", "2026-03-15"],
  [null, "2026-03-03"],
  ["2026-03-20", null],
  ["2026-02-30", "2026-03-10"],
];
const VALUES: Record<string, unknown[]> = {
  customer: ["acme", "ACME", "100%", "%", "_", "o'brien!", "zeta", "nobody", " ", "  acme"],
  status: ["booked", "delayed", "  ", ["booked", "delivered"], ["delayed"]],
  // Fractions and numbers past the integer range on an integer column; blank and unparsable.
  weight: [0, 10, -5, "42", 2.5, -9.5, 1e20, -1e20, 3e9, "  ", "abc", [10, 50], [null, 0], [20, null], [2.5, 50.5], [null, 1e20]],
  shippedOn: DAYS,
  shippedDay: DAYS,
  pickedAt: ["2026-03-10", "2026-03-28", "2026-02-30", ["2026-03-05", "2026-03-15"], ["2026-03-20", null]],
  insured: [true, false],
  carrierId: ["1", "3", "abc", "01", ["1", "2"], ["3", "x"]],
  priority: ["high", "bogus", ["low", "high"], ["bogus"]],
  weightText: ["1", "-", "5"],
  weighed: [true, false],
};
const TYPES: Record<string, GridColumnType> = {
  customer: "text",
  status: "select",
  weight: "number",
  shippedOn: "date",
  shippedDay: "date",
  pickedAt: "date",
  insured: "boolean",
  carrierId: "select",
  priority: "select",
  weightText: "text",
  weighed: "boolean",
};

describe("filters match client-side grids", () => {
  const cases: [string, string, unknown][] = [];
  for (const [field, type] of Object.entries(TYPES)) {
    for (const operator of GRID_FILTER_OPERATORS[type as GridColumnType]) {
      if (operator === "isEmpty" || operator === "isNotEmpty") {
        cases.push([field, operator, undefined]);
        continue;
      }
      const list = operator === "isAnyOf" || operator === "isNoneOf";
      const range = operator === "between";
      for (const value of VALUES[field]!) {
        if (list !== (Array.isArray(value) && type === "select")) continue;
        if (range !== (Array.isArray(value) && type !== "select")) continue;
        cases.push([field, operator, value]);
      }
    }
  }

  it.each(cases)("%s %s %j", async (field, operator, value) => {
    const item = { field, operator, value } as GridFilterItem;
    const server = (await ids(request({ filters: { logic: "and", items: [item] } }))).sort();
    expect(server).toEqual(clientIds(field, TYPES[field]!, item));
  });
});

describe("gridQuery", () => {
  it("joins filters with OR", async () => {
    const items: GridFilterItem[] = [
      { field: "status", operator: "is", value: "delayed" },
      { field: "weight", operator: "gt", value: 80 },
    ];
    const server = (await ids(request({ filters: { logic: "or", items } }))).sort();
    const expected = ROWS.filter(
      (r) => matchesFilterItem(r.status, "select", items[0]!) || matchesFilterItem(r.weight, "number", items[1]!),
    )
      .map((r) => r.id)
      .sort();
    expect(server).toEqual(expected);
  });

  it("keeps OR as wide as the client when a condition matches every row", async () => {
    for (const items of [
      [
        { field: "status", operator: "is", value: "delayed" },
        { field: "weight", operator: "neq", value: "abc" },
      ],
      [
        { field: "status", operator: "is", value: "delayed" },
        { field: "shippedOn", operator: "notOn", value: "2026-02-30" },
      ],
    ] as GridFilterItem[][]) {
      const server = (await ids(request({ filters: { logic: "or", items } }))).sort();
      expect(server).toEqual(ROWS.map((r) => r.id).sort());
    }
  });

  it("searches select columns by their labels when asked", async () => {
    const q = gridQuery(request({ search: "LATE" }), {
      columns: {
        customer: { column: shipments.customer, type: "text" },
        status: { column: shipments.status, type: "select", search: true, labels: { delayed: "Running late", booked: "Booked" } },
        priority: { column: shipments.priority, type: "select", search: true },
      },
    });
    const rows = await db.select({ id: shipments.id }).from(shipments).where(q.where);
    expect(rows.map((r) => r.id).sort()).toEqual(ROWS.filter((r) => r.status === "delayed").map((r) => r.id).sort());
    // Unlabelled values (here "delivered") are searched raw; the enum column too.
    const q2 = gridQuery(request({ search: "high" }), {
      columns: {
        status: { column: shipments.status, type: "select", search: true, labels: { delayed: "Running late" } },
        priority: { column: shipments.priority, type: "select", search: true },
      },
    });
    const rows2 = await db.select({ id: shipments.id }).from(shipments).where(q2.where);
    expect(rows2.map((r) => r.id).sort()).toEqual(ROWS.filter((r) => r.priority === "high").map((r) => r.id).sort());
    // Select columns aren't searched by default.
    expect(gridQuery(request({ search: "x" }), { columns: { status: columns.status! } }).where).toEqual(
      expect.anything(),
    );
    const none = gridQuery(request({ search: "delayed" }), { columns: { status: columns.status! } });
    expect(await db.select({ id: shipments.id }).from(shipments).where(none.where)).toEqual([]);
  });

  it("sorts blank text with nulls, last in both directions", async () => {
    for (const desc of [false, true]) {
      const order = await ids(request({ sort: [{ field: "customer", desc }] }));
      const customers = order.map((id) => ROWS.find((r) => r.id === id)!.customer);
      const filled = customers.filter((c) => c !== null && c.trim() !== "");
      expect(customers.slice(0, filled.length)).toEqual(filled);
    }
  });

  it("searches text columns, ignoring case and treating wildcards literally", async () => {
    expect((await ids(request({ search: "ACME" }))).sort()).toEqual(
      ROWS.filter((r) => (r.customer ?? "").toLowerCase().includes("acme")).map((r) => r.id).sort(),
    );
    expect((await ids(request({ search: "%_" }))).sort()).toEqual(
      ROWS.filter((r) => r.customer === "100%_Off").map((r) => r.id).sort(),
    );
  });

  it("sorts with empty values last in both directions", async () => {
    for (const desc of [false, true]) {
      const order = await ids(request({ sort: [{ field: "weight", desc }] }));
      const weights = order.map((id) => ROWS.find((r) => r.id === id)!.weight);
      const nonNull = weights.filter((w) => w !== null) as number[];
      expect(weights.slice(nonNull.length).every((w) => w === null)).toBe(true);
      expect(nonNull).toEqual([...nonNull].sort((a, b) => (desc ? b - a : a - b)));
    }
  });

  it("pages without overlap thanks to the tie-breaker", async () => {
    const all = await ids(request({ sort: [{ field: "status", desc: false }] }));
    const pages: string[] = [];
    for (let page = 0; page < 6; page++)
      pages.push(...(await ids(request({ sort: [{ field: "status", desc: false }], page, pageSize: 40 }))));
    expect(pages).toEqual(all);
  });

  it("refuses unknown fields, wrong operators and far pages", () => {
    const run = (r: Partial<GridRequest>) => () => gridQuery(request(r), { columns });
    expect(run({ sort: [{ field: "secret", desc: false }] })).toThrow(GridQueryError);
    expect(run({ filters: { logic: "and", items: [{ field: "secret", operator: "is", value: "x" }] } })).toThrow(
      GridQueryError,
    );
    expect(run({ filters: { logic: "and", items: [{ field: "weight", operator: "contains", value: "1" }] } })).toThrow(
      GridQueryError,
    );
    expect(run({ page: 400, pageSize: 25 })).toThrow(/10,000/);
  });

  it("ignores unfinished filters", () => {
    const q = gridQuery(request({ filters: { logic: "and", items: [{ field: "status", operator: "is" }] } }), {
      columns,
    });
    expect(q.where).toBeUndefined();
  });
});

describe("toGridPage", () => {
  it("caps the count", () => {
    expect(toGridPage([1], 12)).toEqual({ rows: [1], rowCount: 12 });
    expect(toGridPage([], 10_001)).toEqual({ rows: [], rowCount: 10_000, rowCountCapped: true });
  });
});
