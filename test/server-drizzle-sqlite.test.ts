/**
 * The Drizzle adapter against SQLite (Node's built-in `node:sqlite`, through drizzle's
 * sqlite-proxy driver): the SQL must be portable, and the rows the same as a client-side grid's.
 * Parameters are checked the way better-sqlite3 checks them: booleans and Dates don't bind.
 */
process.env.TZ = "UTC";

import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/sqlite-proxy";
import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { beforeAll, describe, expect, it } from "vitest";
import {
  EMPTY_FILTER_MODEL,
  GRID_FILTER_OPERATORS,
  matchesFilterItem,
  type GridColumnType,
  type GridFilterItem,
  type GridRequest,
} from "../src/contract.ts";
import { gridQuery, type DrizzleGridColumn } from "../src/drizzle.ts";

const items = sqliteTable("items", {
  id: text("id").primaryKey(),
  name: text("name"),
  qty: integer("qty"),
  day: text("day"),
  active: integer("active", { mode: "boolean" }),
  flag: integer("flag"),
});
type Item = typeof items.$inferSelect;

const columns: Record<string, DrizzleGridColumn> = {
  name: { column: items.name, type: "text" },
  qty: { column: items.qty, type: "number" },
  qtyText: { column: items.qty, type: "text", search: false },
  qtySelect: { column: items.qty, type: "select" },
  day: { column: items.day, type: "date" },
  active: { column: items.active, type: "boolean" },
  // A plain 0/1 integer column and an SQL expression as booleans.
  flag: { column: items.flag, type: "boolean" },
  counted: { column: sql`${items.qty} is not null`, type: "boolean" },
};

const NAMES = [null, "", "  ", "Acme", "acme corp", "100%_Off", "Zeta"];
const ROWS: Item[] = Array.from({ length: 60 }, (_, i) => ({
  id: `I${String(i).padStart(2, "0")}`,
  name: NAMES[i % NAMES.length]!,
  qty: i % 5 === 0 ? null : (i * 7) % 23 - 5,
  day: i % 6 === 0 ? null : `2026-03-${String(1 + (i % 28)).padStart(2, "0")}`,
  active: i % 4 === 0 ? null : i % 3 === 0,
  flag: i % 4 === 1 ? null : i % 2,
}));

const raw = new DatabaseSync(":memory:");
const db = drizzle(async (query, params, method) => {
  for (const p of params)
    if (typeof p === "boolean" || p instanceof Date)
      throw new TypeError("SQLite3 can only bind numbers, strings, bigints, buffers, and null");
  const statement = raw.prepare(query);
  if (method === "run") {
    statement.run(...(params as SQLInputValue[]));
    return { rows: [] };
  }
  statement.setReturnArrays(true);
  const rows = statement.all(...(params as SQLInputValue[])) as unknown as unknown[][];
  return { rows: method === "get" ? (rows[0] ?? []) : rows } as { rows: unknown[] };
});

beforeAll(async () => {
  raw.exec(`create table items (id text primary key, name text, qty integer, day text, active integer, flag integer)`);
  const insert = raw.prepare("insert into items values (?, ?, ?, ?, ?, ?)");
  for (const r of ROWS) insert.run(r.id, r.name, r.qty, r.day, r.active === null ? null : Number(r.active), r.flag);
});

const request = (partial: Partial<GridRequest>): GridRequest => ({
  page: 0,
  pageSize: 500,
  sort: [],
  filters: EMPTY_FILTER_MODEL,
  search: "",
  ...partial,
});

async function ids(r: GridRequest) {
  const q = gridQuery(r, { columns, tieBreaker: items.id });
  const rows = await db
    .select({ id: items.id })
    .from(items)
    .where(q.where)
    .orderBy(...q.orderBy)
    .limit(q.limit)
    .offset(q.offset);
  return rows.map((row) => row.id);
}

const cellValue = (row: Item, field: string): unknown =>
  field === "qtyText" || field === "qtySelect"
    ? row.qty
    : field === "counted"
      ? row.qty !== null
      : row[field as keyof Item];

const VALUES: Record<string, unknown[]> = {
  name: ["acme", "%", " ", "zeta"],
  qty: [0, 2.5, -1.5, 1e20, "  ", "x", [2.5, 10.5], [null, 3]],
  qtyText: ["1", "-"],
  qtySelect: ["2", "02", ["2", "9"]],
  day: ["2026-03-10", "2026-02-30", ["2026-03-05", "2026-03-15"]],
  active: [true, false],
  flag: [true, false],
  counted: [true, false],
};
const TYPES: Record<string, GridColumnType> = {
  name: "text",
  qty: "number",
  qtyText: "text",
  qtySelect: "select",
  day: "date",
  active: "boolean",
  flag: "boolean",
  counted: "boolean",
};

describe("SQLite: filters match client-side grids", () => {
  const cases: [string, string, unknown][] = [];
  for (const [field, type] of Object.entries(TYPES)) {
    for (const operator of GRID_FILTER_OPERATORS[type]) {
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
    const client = ROWS.filter((row) => matchesFilterItem(cellValue(row, field), TYPES[field]!, item))
      .map((row) => row.id)
      .sort();
    expect(server).toEqual(client);
  });

  it("searches and sorts blanks last", async () => {
    expect((await ids(request({ search: "ACME" }))).sort()).toEqual(
      ROWS.filter((r) => (r.name ?? "").toLowerCase().includes("acme")).map((r) => r.id).sort(),
    );
    const order = await ids(request({ sort: [{ field: "name", desc: true }] }));
    const names = order.map((id) => ROWS.find((r) => r.id === id)!.name);
    const filled = names.filter((n) => n !== null && n.trim() !== "");
    expect(names.slice(0, filled.length)).toEqual(filled);
  });
});
