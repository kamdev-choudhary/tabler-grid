/**
 * Number and date text for the grid: in the grid's `locale` when one is given, else the viewer's.
 * Formatters are cached per locale (and per number of decimals), so formatting a column of
 * thousands of cells builds each one once.
 */

const numberFormats = new Map<string, Intl.NumberFormat>();
function numbersTo(decimals: number, locale: string | undefined) {
  const key = `${locale ?? ""}|${decimals}`;
  let format = numberFormats.get(key);
  if (!format) {
    format = new Intl.NumberFormat(locale, { maximumFractionDigits: decimals });
    numberFormats.set(key, format);
  }
  return format;
}

export const formatNumber = (value: number, decimals = 2, locale?: string) =>
  numbersTo(decimals, locale).format(value);

export const formatCount = (value: number, locale?: string) =>
  numbersTo(0, locale).format(value);

const dateFormats = new Map<string, Intl.DateTimeFormat>();
function dateFormat(locale: string | undefined) {
  const key = locale ?? "";
  let format = dateFormats.get(key);
  if (!format) {
    format = new Intl.DateTimeFormat(locale, { dateStyle: "medium" });
    dateFormats.set(key, format);
  }
  return format;
}

/** A day ("2026-11-19") as that calendar day; an instant as its local day. */
export function formatDate(value: string | number | Date, locale?: string): string {
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [y, m, d] = value.split("-").map(Number);
    return dateFormat(locale).format(new Date(y!, m! - 1, d));
  }
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? String(value) : dateFormat(locale).format(date);
}

/**
 * The grid's `locale` (a BCP 47 tag such as "de-DE"), or undefined for the viewer's. Read loosely
 * so it works with the grid context whether it carries `locale` itself or only in its props.
 */
export function gridLocale(grid: object): string | undefined {
  const g = grid as { locale?: string; props?: { locale?: string } };
  return g.locale ?? g.props?.locale ?? undefined;
}
