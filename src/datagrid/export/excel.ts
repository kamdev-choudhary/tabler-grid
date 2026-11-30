import { headerName } from "../core/format.ts";
import type { ExportTable } from "./collect.ts";

/**
 * A real .xlsx: numbers stay numbers, dates stay dates, header row frozen. The writer
 * (write-excel-file) is loaded only when someone exports, so it isn't in the page bundle.
 */
export async function exportExcel(data: ExportTable, fileName: string) {
  const { default: writeXlsxFile } = await import("write-excel-file/browser");
  const header = data.columns.map((c) => ({
    value: headerName(c),
    fontWeight: "bold" as const,
  }));
  const body = data.rows.map((row) =>
    row.map((cell) => {
      if (cell === null) return null;
      if (cell instanceof Date)
        return { value: cell, type: Date, format: "dd mmm yyyy" };
      if (typeof cell === "number") return { value: cell, type: Number };
      if (typeof cell === "boolean") return { value: cell, type: Boolean };
      return { value: cell, type: String };
    }),
  );
  await writeXlsxFile([header, ...body], {
    columns: data.widths.map((w) => ({
      width: Math.max(8, Math.round(w / 7)),
    })),
    stickyRowsCount: 1,
  }).toFile(`${fileName}.xlsx`);
}
