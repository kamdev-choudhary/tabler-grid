import { describe, expect, it } from "vitest";
import { filterRows } from "../src/datagrid/core/filtering.ts";
import { defaultGridState, diffGridState, mergeGridState } from "../src/datagrid/state/grid-state.ts";
import type { GridColumn } from "../src/index.ts";

type Row = { id: string; name: string; status: string; weight: number };
const columns: GridColumn<Row>[] = [
  { field: "id" },
  { field: "name" },
  { field: "status", type: "select", options: [{ value: "late", label: "Running late" }] },
  { field: "weight", type: "number", hidden: true },
];
const base = defaultGridState(columns, { pageSize: 25, checkboxSelection: false, detailPanel: false });

describe("defaultGridState", () => {
  it("starts from the columns", () => {
    expect(base.columnVisibility).toEqual({ weight: false });
    expect(base.pagination).toEqual({ pageIndex: 0, pageSize: 25 });
  });
});

describe("mergeGridState", () => {
  const merge = (partial: unknown) => mergeGridState(base, partial, columns, [25, 50, 100]);

  it("ignores anything that isn't an object", () => {
    expect(merge(null)).toEqual(base);
    expect(merge("x")).toEqual(base);
  });
  it("keeps valid parts and drops unknown columns", () => {
    const next = merge({
      sorting: [{ id: "name", desc: true }, { id: "gone", desc: false }],
      filters: {
        logic: "and",
        items: [
          { field: "status", operator: "is", value: "late" },
          { field: "gone", operator: "is", value: "x" },
        ],
      },
      search: "abc",
      density: "compact",
    });
    expect(next.sorting).toEqual([{ id: "name", desc: true }]);
    expect(next.filters.items).toEqual([{ field: "status", operator: "is", value: "late" }]);
    expect(next.search).toBe("abc");
    expect(next.density).toBe("compact");
  });
  it("ignores malformed filters and densities", () => {
    const next = merge({ filters: { logic: "nope" }, density: "huge" });
    expect(next.filters).toEqual(base.filters);
    expect(next.density).toBe("standard");
  });
});

describe("diffGridState", () => {
  it("returns only what changed", () => {
    expect(diffGridState(base, base)).toEqual({});
    expect(diffGridState(base, { ...base, search: "x" })).toEqual({ search: "x" });
  });
});

describe("filterRows", () => {
  const rows: Row[] = [
    { id: "1", name: "Ana", status: "late", weight: 5 },
    { id: "2", name: "Bo", status: "ok", weight: 50 },
  ];
  it("searches formatted text, including select labels", () => {
    expect(filterRows(rows, columns, base.filters, "running").map((r) => r.id)).toEqual(["1"]);
  });
  it("applies the filter model", () => {
    const filters = { logic: "and" as const, items: [{ field: "weight", operator: "gt" as const, value: 10 }] };
    expect(filterRows(rows, columns, filters, "").map((r) => r.id)).toEqual(["2"]);
  });
  it("returns the same array when nothing filters", () => {
    expect(filterRows(rows, columns, base.filters, "  ")).toBe(rows);
  });
});
