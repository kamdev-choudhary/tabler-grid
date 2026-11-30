/**
 * The Drizzle adapter: turning a request into WHERE / ORDER BY (no database). Rendering the SQL
 * text with the PostgreSQL dialect is what a driver does next, so it's measured too.
 */
import { boolean, date, integer, numeric, pgEnum, pgTable, text } from "drizzle-orm/pg-core";
import { PgDialect } from "drizzle-orm/pg-core";
import { and } from "drizzle-orm";
import { describe, test } from "vitest";
import type { GridRequest } from "../src/datagrid/contract.ts";
import { gridQuery as gridQueryImport, type GridQueryOptions } from "../src/drizzle.ts";
import { FILTERS, STATUS_OPTIONS } from "./data.ts";
import { LIGHT, times } from "./options.ts";

const gridQuery = gridQueryImport;

const status = pgEnum("status", ["open", "in_transit", "customs", "delivered", "cancelled", "on_hold"]);
const shipments = pgTable("shipments", {
  id: integer("id").primaryKey(),
  name: text("name"),
  city: text("city"),
  status: status("status"),
  amount: numeric("amount", { mode: "number" }),
  createdAt: date("created_at"),
  active: boolean("active"),
});

const OPTIONS: GridQueryOptions = {
  columns: {
    id: { column: shipments.id, type: "number", notNull: true },
    name: { column: shipments.name, type: "text" },
    city: { column: shipments.city, type: "text" },
    status: {
      column: shipments.status,
      type: "select",
      search: true,
      labels: Object.fromEntries(STATUS_OPTIONS.map((o) => [o.value, o.label])),
    },
    amount: { column: shipments.amount, type: "number" },
    createdAt: { column: shipments.createdAt, type: "date" },
    active: { column: shipments.active, type: "boolean" },
  },
  tieBreaker: shipments.id,
};

const REQUEST: GridRequest = {
  page: 3,
  pageSize: 50,
  sort: [
    { field: "status", desc: false },
    { field: "amount", desc: true },
  ],
  filters: FILTERS.five,
  search: "berg",
};

describe("drizzle gridQuery", () => {
  const dialect = new PgDialect();
  test("5 filters + search + 2 sorts", async ({ bench }) => {
    await bench.compare(
      bench("gridQuery x100", times(100, () => gridQuery(REQUEST, OPTIONS))),
      bench(
        "gridQuery + render SQL x100",
        times(100, () => {
          const q = gridQuery(REQUEST, OPTIONS);
          return dialect.sqlToQuery(and(q.where, ...q.orderBy)!);
        }),
      ),
      LIGHT,
    );
  });
});
