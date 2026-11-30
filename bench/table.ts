/**
 * A TanStack table built the way core/use-data-grid.ts builds it (same feature registry, same
 * column defs, multi-sort on), without React. table-core is not a direct dependency, so its
 * store-backed reactivity bindings are loaded from next to @tanstack/react-table (the same
 * table-core instance react-table uses).
 */
import { realpathSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { constructTable, type SortingState } from "@tanstack/react-table";
import { buildColumnDefs } from "../src/datagrid/core/columns.ts";
import { gridFeatures } from "../src/datagrid/core/features.ts";
import type { GridColumn } from "../src/datagrid/types/column.ts";

const require = createRequire(import.meta.url);
const reactTableDir = dirname(realpathSync(require.resolve("@tanstack/react-table/package.json")));
const { storeReactivityBindings } = (await import(
  pathToFileURL(join(reactTableDir, "..", "table-core", "dist", "store-reactivity-bindings.js")).href
)) as { storeReactivityBindings: () => unknown };

type Row = { id: string };

export function createGridTable<T extends Row>(rows: readonly T[], columns: readonly GridColumn<T>[]) {
  const defs = buildColumnDefs(columns, {
    checkboxSelection: false,
    detailPanel: false,
    serverSide: false,
    enableGrouping: true,
  });
  // oxlint-disable-next-line typescript/no-explicit-any -- the table's generics don't matter here
  const table: any = constructTable({
    features: { ...gridFeatures, coreReactivityFeature: storeReactivityBindings() },
    columns: defs,
    data: rows as T[],
    getRowId: (row: T) => row.id,
    enableMultiSort: true,
    autoResetPageIndex: false,
    autoResetExpanded: false,
  } as never);
  return {
    table,
    defs,
    /** Sorted rows; recomputed only when the sorting changed since the last call. */
    sorted(sorting: SortingState): readonly { original: T }[] {
      table.setSorting(sorting);
      return table.getSortedRowModel().rows;
    },
  };
}
