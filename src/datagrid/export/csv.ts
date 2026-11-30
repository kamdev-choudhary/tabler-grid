import { toDayKey } from "../contract.ts";
import { headerName } from "../core/format.ts";
import { DEFAULT_LOCALE_TEXT, type BooleanText } from "../core/locale-text.ts";
import type { ExportCell, ExportTable } from "./collect.ts";
import { downloadBlob } from "./download.ts";

/** Byte-order mark: tells Excel the file is UTF-8 (otherwise accented and non-Latin text comes out garbled). */
const BOM = String.fromCharCode(0xfeff);

/** CSV with a BOM, so Excel opens non-ASCII text correctly. */
export function exportCsv(
  data: ExportTable,
  fileName: string,
  text: BooleanText = DEFAULT_LOCALE_TEXT,
) {
  const lines = [
    data.columns.map((c) => csvField(headerName(c))).join(","),
    ...data.rows.map((row) =>
      row
        .map((cell) => csvField(toText(cell, text), typeof cell === "string"))
        .join(","),
    ),
  ];
  downloadBlob(
    new Blob([BOM, `${lines.join("\r\n")}\r\n`], {
      type: "text/csv;charset=utf-8",
    }),
    `${fileName}.csv`,
  );
}

function toText(cell: ExportCell, text: BooleanText): string {
  if (cell === null) return "";
  if (cell instanceof Date) return toDayKey(cell) ?? "";
  if (typeof cell === "boolean") return cell ? text.yes : text.no;
  return String(cell);
}

/** What a spreadsheet may run as a formula: = + - @ (also full-width), a tab or a line break. */
const FORMULA_START = /^[=+\-@\uFF1D\uFF0B\uFF0D\uFF20\t\r\n]/;
// "-12.5" written as text is still just a number to a spreadsheet, never a formula.
const PLAIN_NUMBER = /^[+-]?\d+(\.\d+)?$/;

/**
 * One CSV field: quoted when needed. Text starting with = + - @ (or their full-width forms, or a
 * tab or line break), also after leading spaces, gets a leading ' so spreadsheets show it rather
 * than run it as a formula. Only text: a number such as -500 must stay a number, or debits and
 * refunds stop adding up in Excel (text that is just a number, like "-500", stays as it is too).
 * Headers count as text.
 */
export function csvField(value: string, isText = true): string {
  const risky =
    FORMULA_START.test(value) || FORMULA_START.test(value.trimStart());
  const safe = isText && risky && !PLAIN_NUMBER.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}
