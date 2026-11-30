/**
 * CSV export (export/csv.ts): `csvField` per cell, and `exportCsv` end to end with the browser
 * download replaced by a stub that keeps the Blob (no file is saved, nothing is clicked).
 */
import { afterAll, beforeAll, describe, test } from "vitest";
import { csvField as csvFieldImport, exportCsv as exportCsvImport } from "../src/datagrid/export/csv.ts";
import type { ExportCell, ExportTable } from "../src/datagrid/export/collect.ts";
import { COLUMNS, ROWS_100K, type BenchRow } from "./data.ts";
import { FRESH, HEAVY, LIGHT, consume } from "./options.ts";

const csvField = csvFieldImport;
const exportCsv = exportCsvImport;

/** 100k cells of the kinds an export meets: plain text, commas, quotes, formulas, numbers. */
const CELLS: string[] = ROWS_100K.slice(0, 100_000).map((row, i) => {
  switch (i % 8) {
    case 0:
      return row.name ?? "";
    case 1:
      return `${row.city ?? ""}, NL`;
    case 2:
      return `He said "${row.name ?? ""}"`;
    case 3:
      return `=SUM(A${i})`;
    case 4:
      return `-${row.amount ?? 0}`;
    case 5:
      return `  +${row.id}`;
    case 6:
      return `line\nbreak ${i}`;
    default:
      return row.id;
  }
});

/** The table collectExport hands to exportCsv: typed cells (Date for dates, null for empty). */
function exportTable(rows: readonly BenchRow[]): ExportTable {
  return {
    columns: COLUMNS,
    widths: COLUMNS.map(() => 160),
    rows: rows.map((row): ExportCell[] => [
      row.id,
      row.name,
      row.city,
      row.status,
      row.amount,
      row.createdAt ? new Date(`${row.createdAt}T00:00:00`) : null,
      row.active,
    ]),
  };
}

describe("csv", () => {
  test("csvField x100k cells", async ({ bench }) => {
    await bench("csvField x100k", () => {
      let length = 0;
      for (const cell of CELLS) length += csvField(cell).length;
      consume(length);
    }).run(LIGHT);
  });

  describe("exportCsv (download stubbed)", () => {
    const saved: Record<string, unknown> = {};
    let lastBlob: Blob | undefined;
    beforeAll(() => {
      saved.createObjectURL = URL.createObjectURL;
      saved.revokeObjectURL = URL.revokeObjectURL;
      saved.document = (globalThis as { document?: unknown }).document;
      URL.createObjectURL = (blob: Blob) => {
        lastBlob = blob;
        return "blob:bench";
      };
      URL.revokeObjectURL = () => {};
      const link = { click() {}, remove() {} };
      (globalThis as { document?: unknown }).document = {
        createElement: () => link,
        body: { append() {} },
      };
    });
    afterAll(() => {
      URL.createObjectURL = saved.createObjectURL as typeof URL.createObjectURL;
      URL.revokeObjectURL = saved.revokeObjectURL as typeof URL.revokeObjectURL;
      (globalThis as { document?: unknown }).document = saved.document;
    });

    for (const [label, count, options] of [
      ["10k rows", 10_000, LIGHT],
      ["100k rows", 100_000, HEAVY],
    ] as const)
      test(label, async ({ bench }) => {
        const table = exportTable(ROWS_100K.slice(0, count));
        await bench(`exportCsv ${label} x7 columns`, FRESH, () => {
          exportCsv(table, "bench");
          consume(lastBlob?.size);
        }).run(options);
        if (!lastBlob || lastBlob.size < count * 20) throw new Error("exportCsv produced no CSV");
      });
  });
});
