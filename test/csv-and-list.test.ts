import { describe, expect, it, vi } from "vitest";
import type { GridRequest } from "../src/contract.ts";
import { csvField, fromListResponse, toListParams } from "../src/index.ts";

describe("csvField", () => {
  it.each([
    ["plain", true, "plain"],
    ["a,b", true, '"a,b"'],
    ['say "hi"', true, '"say ""hi"""'],
    ["line\nbreak", true, '"line\nbreak"'],
    ["=SUM(A1)", true, "'=SUM(A1)"],
    ["@cmd", true, "'@cmd"],
    ["-500", true, "-500"],
    ["-500", false, "-500"],
    ["+1 555", true, "'+1 555"],
  ])("%j (text: %s) → %j", (value, isText, expected) => {
    expect(csvField(value, isText)).toBe(expected);
  });
});

describe("toListParams", () => {
  const request: GridRequest = {
    page: 1,
    pageSize: 20,
    sort: [{ field: "name", desc: true }],
    filters: { logic: "and", items: [{ field: "status", operator: "is", value: "open" }] },
    search: " acme ",
  };

  it("maps page, sort, search and single-value filters", () => {
    expect(toListParams(request, { sortMap: { name: "last_name" }, filterMap: { status: "state" } })).toEqual({
      page: 2,
      perPage: 20,
      q: "acme",
      sort: "last_name",
      dir: "desc",
      state: "open",
    });
  });

  it("drops what the endpoint can't apply, with a warning", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const params = toListParams({
      ...request,
      filters: {
        logic: "or",
        items: [
          { field: "a", operator: "contains", value: "x" },
          { field: "b", operator: "is", value: "y" },
        ],
      },
    });
    expect(params).not.toHaveProperty("a");
    expect(params.b).toBe("y");
    expect(warn).toHaveBeenCalledOnce();
    warn.mockRestore();
  });

  it("can send the whole filter model as JSON", () => {
    expect(toListParams(request, { filterModel: true }).filters).toBe(
      JSON.stringify({ logic: "and", items: [{ field: "status", operator: "is", value: "open" }] }),
    );
  });
});

describe("fromListResponse", () => {
  it("reads data and meta.total", () => {
    expect(fromListResponse({ data: [1, 2], meta: { total: 40 } })).toEqual({
      rows: [1, 2],
      rowCount: 40,
      meta: { total: 40 },
    });
    expect(fromListResponse({ data: [1] }).rowCount).toBe(1);
  });
});
