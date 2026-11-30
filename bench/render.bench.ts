/**
 * The React grid in jsdom: mounting with 10k client rows, and the re-render after a sort change
 * (a controlled `state.sorting`, as a header click would set). jsdom has no layout or paint, so
 * this measures React + the grid's own work (state, TanStack row models, virtualizer, cells),
 * not the browser's.
 */
import { act, cleanup, render, type RenderResult } from "@testing-library/react";
import { createElement } from "react";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { DataGrid } from "../src/datagrid/index.ts";
import type { DataGridProps, GridSortingItem } from "../src/datagrid/types/grid.ts";
import { COLUMNS, ROWS_10K, type BenchRow } from "./data.ts";
import { FRESH, HEAVY, collectGarbage } from "./options.ts";

const getRowId = (row: BenchRow) => row.id;

function grid(props: Partial<DataGridProps<BenchRow>> = {}) {
  return createElement(DataGrid<BenchRow>, {
    "aria-label": "Shipments",
    rows: ROWS_10K,
    columns: COLUMNS,
    getRowId,
    ...props,
  } as DataGridProps<BenchRow>);
}

const rowCount = (view: RenderResult) => view.container.querySelectorAll('[role="row"]').length;

describe("DataGrid 10k rows", () => {
  for (const paginationMode of ["pages", "infinite"] as const)
    test(`mount (${paginationMode})`, async ({ bench }) => {
      let view: RenderResult | undefined;
      await bench(
        `mount 10k rows, ${paginationMode}`,
        {
          afterEach: () => cleanup(),
          beforeEach: collectGarbage,
        },
        () => {
          act(() => {
            view = render(grid({ paginationMode }));
          });
        },
      ).run(HEAVY);
      view = render(grid({ paginationMode }));
      expect(rowCount(view)).toBeGreaterThan(5);
      cleanup();
    });

  describe("sort change", () => {
    let view: RenderResult;
    let flip = false;
    const sortBy = (sorting: GridSortingItem[]) =>
      act(() => {
        view.rerender(grid({ state: { sorting } }));
      });
    beforeAll(() => {
      view = render(grid({ state: { sorting: [] } }));
    });
    afterAll(() => cleanup());

    for (const [label, field] of [
      ["number", "amount"],
      ["text", "name"],
      ["date", "createdAt"],
    ] as const)
      test(`re-render after sort (${label})`, async ({ bench }) => {
        await bench(
          `re-render after sort by ${field}`,
          FRESH,
          // Each sample sorts the other way round from the last, so every sample re-sorts.
          () => {
            flip = !flip;
            sortBy([{ id: field, desc: flip }]);
          },
        ).run(HEAVY);
        expect(rowCount(view)).toBeGreaterThan(5);
      });
  });
});
