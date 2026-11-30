/**
 * Sorting through the grid's own comparators (core/columns.ts) and TanStack's sorted row model,
 * as a header click does: the core row model (and each row's cached cell values) already
 * exists; only the sort runs. `beforeEach` resets to unsorted, untimed.
 */
import type { SortingState } from "@tanstack/react-table";
import { describe, test } from "vitest";
import { COLUMNS, ROWS_100K, ROWS_10K, type BenchRow } from "./data.ts";
import { FRESH, HEAVY, LIGHT, collectGarbage, consume } from "./options.ts";
import { createGridTable as createGridTableImport } from "./table.ts";

const createGridTable = createGridTableImport;

const sorts: [string, SortingState][] = [
  ["text (name)", [{ id: "name", desc: false }]],
  ["number (amount)", [{ id: "amount", desc: false }]],
  ["date (createdAt)", [{ id: "createdAt", desc: false }]],
  ["select (status)", [{ id: "status", desc: false }]],
  ["boolean (active) desc", [{ id: "active", desc: true }]],
  ["multi: status, amount desc", [{ id: "status", desc: false }, { id: "amount", desc: true }]],
];

for (const [size, rows, options] of [
  ["10k", ROWS_10K, LIGHT],
  ["100k", ROWS_100K, HEAVY],
] as const) {
  describe(`sorted row model ${size}`, () => {
    const grid = createGridTable<BenchRow>(rows, COLUMNS);
    grid.table.getCoreRowModel();
    for (const [name, sorting] of sorts)
      test(name, async ({ bench }) => {
        await bench(
          name,
          {
            beforeEach: () => {
              grid.sorted([]);
              collectGarbage();
            },
          },
          () => consume(grid.sorted(sorting)),
        ).run(options);
      });
  });
}

describe("core row model 100k", () => {
  // What a new `rows` array costs before any sort: TanStack builds a row object per data row.
  test("build rows (no sort)", async ({ bench }) => {
    await bench("build rows", FRESH, () => {
      const grid = createGridTable<BenchRow>(ROWS_100K, COLUMNS);
      consume(grid.table.getCoreRowModel().rows.length);
    }).run(HEAVY);
  });
});

describe("comparators over 100k (Array.prototype.sort)", () => {
  // The grid's sortFn for each column type, called directly: no TanStack row model, no
  // sortUndefined handling, values already read. Isolates the comparator's own cost.
  const { defs } = createGridTable<BenchRow>(ROWS_10K, COLUMNS);
  type Stub = { value: unknown; getValue: () => unknown };
  const stubs = (field: keyof BenchRow): Stub[] =>
    ROWS_100K.flatMap((row) => {
      const value = row[field];
      // Empty values never reach the comparator (sortUndefined: "last" handles them).
      if (value === null) return [];
      const stub: Stub = { value, getValue: () => stub.value };
      return [stub];
    });
  const sortFnOf = (field: string) => {
    const def = defs.find((d) => d.id === field) as unknown as { sortFn: (a: Stub, b: Stub, id: string) => number };
    return def.sortFn;
  };
  const cases = ["name", "amount", "createdAt", "status", "active"] as const;
  for (const field of cases)
    test(field, async ({ bench }) => {
      const input = stubs(field);
      const sortFn = sortFnOf(field);
      await bench(`${field} comparator`, FRESH, () => consume(input.slice().sort((a, b) => sortFn(a, b, field)))).run(HEAVY);
    });
});
