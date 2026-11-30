import { describe, test } from "vitest";
import { filterRows as filterRowsImport } from "../src/datagrid/core/filtering.ts";
import {
  matchesFilterModel as matchesFilterModelImport,
  type GridColumnType,
  type GridFilterModel,
} from "../src/datagrid/contract.ts";
import { COLUMNS, FILTERS, ROWS_100K, ROWS_10K, SEARCH, type BenchRow } from "./data.ts";
import { FRESH, HEAVY, LIGHT, consume } from "./options.ts";

// Local constants: no module-export getter in the timed loop.
const filterRows = filterRowsImport;
const matchesFilterModel = matchesFilterModelImport;

const cases: [string, GridFilterModel, string][] = [
  ["single filter", FILTERS.single, ""],
  ["AND of 3", FILTERS.and3, ""],
  ["OR of 3", FILTERS.or3, ""],
  ["search only", FILTERS.none, SEARCH],
  ["filter + search", FILTERS.and3, SEARCH],
];

for (const [size, rows, options, fnOptions] of [
  ["10k", ROWS_10K, LIGHT, {}],
  ["100k", ROWS_100K, HEAVY, FRESH],
] as const) {
  describe(`filterRows ${size}`, () => {
    for (const [name, filters, search] of cases)
      test(name, async ({ bench }) => {
        await bench(name, fnOptions, () => consume(filterRows(rows, COLUMNS, filters, search))).run(options);
      });
  });
}

describe("matchesFilterModel", () => {
  const types = new Map<string, GridColumnType>(COLUMNS.map((c) => [c.field, c.type ?? "text"]));
  const getType = (field: string) => types.get(field);
  const sample = ROWS_10K;
  const loop = (model: GridFilterModel) => () => {
    let hits = 0;
    for (const row of sample) {
      const record = row as Record<string, unknown>;
      if (matchesFilterModel(model, (field) => record[field], getType)) hits++;
    }
    consume(hits);
  };
  // 10k calls per sample: divide the mean by 10,000 for the per-row cost.
  test("per row, x10k rows", async ({ bench }) => {
    await bench.compare(
      bench("single filter x10k", loop(FILTERS.single)),
      bench("AND of 3 x10k", loop(FILTERS.and3)),
      bench("OR of 3 x10k", loop(FILTERS.or3)),
      bench("5 filters x10k", loop(FILTERS.five)),
      LIGHT,
    );
  });
});
