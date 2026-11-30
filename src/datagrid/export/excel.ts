import { headerName } from "../core/format.ts";
import type { ExportCell, ExportTable } from "./collect.ts";

/**
 * A date for the writer. Export cells hold dates as the browser shows them: a day
 * ("YYYY-MM-DD") as local midnight, an instant as its local time. Excel dates have no zone and
 * the writer reads a Date by its UTC fields (getTime), so the local fields move into the UTC
 * fields: a day becomes UTC midnight of that day, an instant its local wall-clock time.
 * Otherwise a day comes out a day early east of UTC, and an instant shows its UTC day.
 */
function excelDate(date: Date): Date {
  const utc = new Date(0);
  utc.setUTCFullYear(date.getFullYear(), date.getMonth(), date.getDate());
  utc.setUTCHours(
    date.getHours(),
    date.getMinutes(),
    date.getSeconds(),
    date.getMilliseconds(),
  );
  return utc;
}

/** One cell as write-excel-file takes it. */
export function toExcelCell(cell: ExportCell) {
  if (cell === null) return null;
  if (cell instanceof Date)
    return { value: excelDate(cell), type: Date, format: "dd mmm yyyy" };
  if (typeof cell === "number") return { value: cell, type: Number };
  if (typeof cell === "boolean") return { value: cell, type: Boolean };
  return { value: cell, type: String };
}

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
  const body = data.rows.map((row) => row.map(toExcelCell));
  await writeXlsxFile([header, ...body], {
    columns: data.widths.map((w) => ({
      width: Math.max(8, Math.round(w / 7)),
    })),
    stickyRowsCount: 1,
  }).toFile(`${fileName}.xlsx`);
}
