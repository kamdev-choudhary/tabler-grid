/** Number and date text for the grid, in the viewer's locale. */

const numberFormats = new Map<number, Intl.NumberFormat>();
function numbersTo(decimals: number) {
  let format = numberFormats.get(decimals);
  if (!format) {
    format = new Intl.NumberFormat(undefined, { maximumFractionDigits: decimals });
    numberFormats.set(decimals, format);
  }
  return format;
}

export const formatNumber = (value: number, decimals = 2) => numbersTo(decimals).format(value);

export const formatCount = (value: number) => numbersTo(0).format(value);

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });

/** A day ("2026-11-19") as that calendar day; an instant as its local day. */
export function formatDate(value: string | number | Date): string {
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [y, m, d] = value.split("-").map(Number);
    return dateFormat.format(new Date(y!, m! - 1, d));
  }
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? String(value) : dateFormat.format(date);
}
