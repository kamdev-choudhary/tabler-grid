/**
 * The Drizzle adapter against real Postgres (PGlite, in process): for every operator, the rows the
 * database returns must be exactly the rows a client-side grid keeps.
 */
process.env.TZ = "UTC";

import { PGlite } from "@electric-sql/pglite";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { boolean, date, integer, pgTable, text, timestamp } from "drizzle-orm/pg-core";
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

const shipments = pgTable("shipments", {
  id: text("id").primaryKey(),
  customer: text("customer"),
  status: text("status"),
  weight: integer("weight"),
  shippedOn: date("shipped_on", { mode: "string" }),
  pickedAt: timestamp("picked_at", { withTimezone: true, mode: "date" }),
  insured: boolean("insured"),
});
type Shipment = typeof shipments.$inferSelect;

const columns: Record<string, DrizzleGridColumn> = {
  customer: { column: shipments.customer, type: "text" },
  status: { column: shipments.status, type: "select" },
  weight: { column: shipments.weight, type: "number" },
  shippedOn: { column: shipments.shippedOn, type: "date" },
  pickedAt: { column: shipments.pickedAt, type: "date", dateKind: "timestamp" },
  insured: { column: shipments.insured, type: "boolean" },
  id: { column: shipments.id, type: "text", notNull: true, search: false },
};

// Deliberately awkward data: nulls, blanks, LIKE wildcards, quotes, mixed case.
const CUSTOMERS = [null, "", "  ", "Acme", "acme corp", "100%_Off", "O'Brien!", "Zeta", "ACME"];
const STATUSES = [null, "", "booked", "delayed", "delivered"];
function makeRows(): Shipment[] {
  let seed = 7;
  const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const pick = <T>(list: readonly T[]) => list[Math.floor(rand() * list.length)]!;
  return Array.from({ length: 240 }, (_, i) => {
    const day = 1 + Math.floor(rand() * 28);
    const hour = Math.floor(rand() * 24);
    return {
      id: `S${String(i).padStart(3, "0")}`,
      customer: pick(CUSTOMERS),
      status: pick(STATUSES),
      weight: rand() < 0.15 ? null : Math.floor(rand() * 100) - 10,
      shippedOn: rand() < 0.15 ? null : `2026-03-${String(day).padStart(2, "0")}`,
      pickedAt: rand() < 0.15 ? null : new Date(Date.UTC(2026, 2, day, hour, 30)),
      insured: rand() < 0.2 ? null : rand() < 0.5,
    };
  });
}
const ROWS = makeRows();

let client: PGlite;
let db: ReturnType<typeof drizzle>;

beforeAll(async () => {
  client = new PGlite();
  db = drizzle({ client });
  await db.execute(sql`create table shipments (
    id text primary key, customer text, status text, weight integer,
    shipped_on date, picked_at timestamptz, insured boolean)`);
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

const clientIds = (field: keyof Shipment, type: GridColumnType, item: GridFilterItem) =>
  ROWS.filter((row) => matchesFilterItem(row[field], type, item))
    .map((row) => row.id)
    .sort();

const VALUES: Record<string, unknown[]> = {
  customer: ["acme", "ACME", "100%", "%", "_", "o'brien!", "zeta", "nobody"],
  status: ["booked", "delayed", ["booked", "delivered"], ["delayed"]],
  weight: [0, 10, -5, "42", [10, 50], [null, 0], [20, null]],
  shippedOn: ["2026-03-10", "2026-03-01", ["2026-03-05", "2026-03-15"], [null, "2026-03-03"], ["2026-03-20", null]],
  pickedAt: ["2026-03-10", "2026-03-28", ["2026-03-05", "2026-03-15"], ["2026-03-20", null]],
  insured: [true, false],
};
const TYPES: Record<string, GridColumnType> = {
  customer: "text",
  status: "select",
  weight: "number",
  shippedOn: "date",
  pickedAt: "date",
  insured: "boolean",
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
    expect(server).toEqual(clientIds(field as keyof Shipment, TYPES[field]!, item));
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
