/**
 * Excel dates have no time zone: what the writer gets must be the day (and wall-clock time) the
 * grid shows, in any zone. Node applies a change to process.env.TZ immediately.
 */
import { afterAll, describe, expect, it } from "vitest";
import { toDate } from "../src/datagrid/core/format.ts";
import { toExcelCell } from "../src/datagrid/export/excel.ts";

const zone = process.env.TZ;
afterAll(() => {
  process.env.TZ = zone;
});

const written = (cell: Parameters<typeof toExcelCell>[0]) =>
  (toExcelCell(cell) as { value: Date }).value.toISOString();

describe.each(["Europe/Berlin", "America/New_York", "Asia/Tokyo", "UTC"])("toExcelCell in %s", (tz) => {
  it("writes a day as UTC midnight of that day", () => {
    process.env.TZ = tz;
    expect(written(toDate("2026-03-10"))).toBe("2026-03-10T00:00:00.000Z");
    expect(written(toDate("2026-10-25"))).toBe("2026-10-25T00:00:00.000Z");
  });

  it("writes an instant as its local wall-clock time", () => {
    process.env.TZ = tz;
    // 23:30 UTC on 9 March: already 10 March in Berlin and Tokyo, still 9 March in New York.
    const instant = new Date(Date.UTC(2026, 2, 9, 23, 30));
    const local = new Date(instant);
    const expected = `${local.getFullYear()}-${String(local.getMonth() + 1).padStart(2, "0")}-${String(local.getDate()).padStart(2, "0")}T${String(local.getHours()).padStart(2, "0")}:30:00.000Z`;
    expect(written(instant)).toBe(expected);
    if (tz === "Europe/Berlin") expect(written(instant)).toBe("2026-03-10T00:30:00.000Z");
    if (tz === "America/New_York") expect(written(instant)).toBe("2026-03-09T19:30:00.000Z");
  });
});

it("passes other cells through", () => {
  expect(toExcelCell(null)).toBeNull();
  expect(toExcelCell(-5)).toEqual({ value: -5, type: Number });
  expect(toExcelCell(true)).toEqual({ value: true, type: Boolean });
  expect(toExcelCell("x")).toEqual({ value: "x", type: String });
});
