/**
 * Grid state: merging an untrusted partial state (URL, saved view) over the defaults, and the
 * diff written back to the URL on every state change.
 */
import { describe, test } from "vitest";
import {
  defaultGridState as defaultGridStateImport,
  diffGridState as diffGridStateImport,
  mergeGridState as mergeGridStateImport,
} from "../src/datagrid/state/grid-state.ts";
import type { GridColumn } from "../src/datagrid/types/column.ts";
import type { GridState } from "../src/datagrid/types/grid.ts";
import { COLUMNS, FILTERS, type BenchRow } from "./data.ts";
import { LIGHT, times } from "./options.ts";

const defaultGridState = defaultGridStateImport;
const diffGridState = diffGridStateImport;
const mergeGridState = mergeGridStateImport;

const PAGE_SIZES = [25, 50, 100];

/** A wide grid: the 7 typed columns plus 53 more text columns (60 in all). */
const WIDE: GridColumn<BenchRow>[] = [
  ...COLUMNS,
  ...Array.from({ length: 53 }, (_, i) => ({ field: `extra${i}`, headerName: `Extra ${i}` })),
];

/** What a saved view (or a URL) holds: a bit of everything, plus a stale column. */
function savedView(columns: readonly GridColumn<BenchRow>[]): Partial<GridState> {
  const fields = columns.map((c) => c.field);
  return {
    sorting: [
      { id: "status", desc: false },
      { id: "amount", desc: true },
      { id: "removedColumn", desc: false },
    ],
    filters: FILTERS.five,
    search: "berg",
    columnVisibility: Object.fromEntries(fields.filter((_, i) => i % 3 === 0).map((f) => [f, false])),
    columnOrder: [...fields].reverse(),
    columnPinning: { start: ["id"], end: ["active"] },
    columnSizing: Object.fromEntries(fields.map((f, i) => [f, 80 + i])),
    grouping: ["status"],
    pagination: { pageIndex: 3, pageSize: 50 },
    density: "compact",
  };
}

for (const [label, columns] of [
  ["7 columns", COLUMNS],
  ["60 columns", WIDE],
] as const) {
  describe(`grid state, ${label}`, () => {
    const base = defaultGridState(columns, { pageSize: 25, checkboxSelection: true, detailPanel: false });
    const partial = savedView(columns);
    // The JSON round trip is what really happens: views and URLs are parsed from text.
    const json = JSON.stringify(partial);
    const merged = mergeGridState(base, JSON.parse(json), columns, PAGE_SIZES);
    const sortedOnly: GridState = { ...base, sorting: [{ id: "name", desc: false }] };

    test("mergeGridState", async ({ bench }) => {
      await bench(
        "mergeGridState (parsed view) x1000",
        times(1000, () => mergeGridState(base, JSON.parse(json), columns, PAGE_SIZES)),
      ).run(LIGHT);
    });
    test("diffGridState", async ({ bench }) => {
      await bench.compare(
        bench("diffGridState (everything changed) x1000", times(1000, () => diffGridState(base, merged))),
        bench("diffGridState (one sort) x1000", times(1000, () => diffGridState(base, sortedOnly))),
        LIGHT,
      );
    });
  });
}
