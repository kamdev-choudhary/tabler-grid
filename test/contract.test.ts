import { describe, expect, it } from "vitest";
import {
  EMPTY_FILTER_MODEL,
  GRID_FILTER_OPERATORS,
  isBlankValue,
  isFilterItemComplete,
  matchesFilterItem,
  matchesFilterModel,
  parseFilterModel,
  toDayKey,
  toFilterNumber,
  type GridFilterItem,
  type GridRequest,
} from "../src/contract.ts";
import { encodeGridRequest } from "../src/index.ts";
import { gridFilterModelSchema, gridRequestSchema, gridSortItemSchema } from "../src/zod.ts";

const item = (operator: GridFilterItem["operator"], value?: GridFilterItem["value"]): GridFilterItem =>
  value === undefined ? { field: "f", operator } : { field: "f", operator, value };

describe("matchesFilterItem: text", () => {
  const cases: [GridFilterItem["operator"], unknown, GridFilterItem["value"], boolean][] = [
    ["contains", "Rotterdam", "TTER", true],
    ["contains", "Rotterdam", "hamburg", false],
    ["notContains", "Rotterdam", "ham", true],
    ["equals", "Rotterdam", "rotterdam", true],
    ["notEquals", "Rotterdam", "rotterdam", false],
    ["startsWith", "Rotterdam", "rot", true],
    ["endsWith", "Rotterdam", "DAM", true],
    ["endsWith", "Rotterdam", "rot", false],
    ["isEmpty", "", undefined, true],
    ["isEmpty", "  ", undefined, true],
    ["isEmpty", "x", undefined, false],
    ["isNotEmpty", "x", undefined, true],
    ["isNotEmpty", null, undefined, false],
  ];
  it.each(cases)("%s(%j, %j) is %s", (operator, value, target, expected) => {
    expect(matchesFilterItem(value, "text", item(operator, target))).toBe(expected);
  });
});

describe("matchesFilterItem: number", () => {
  const cases: [GridFilterItem["operator"], unknown, GridFilterItem["value"], boolean][] = [
    ["eq", 5, 5, true],
    ["eq", "5", 5, true],
    ["neq", 5, 6, true],
    ["gt", 5, 4, true],
    ["gt", 5, 5, false],
    ["gte", 5, 5, true],
    ["lt", 5, 6, true],
    ["lte", 5, 5, true],
    ["between", 5, [1, 10], true],
    ["between", 50, [1, 10], false],
    ["between", 50, [10, null], true],
    ["between", 5, [null, 4], false],
    ["isEmpty", null, undefined, true],
    ["isNotEmpty", 0, undefined, true],
  ];
  it.each(cases)("%s(%j, %j) is %s", (operator, value, target, expected) => {
    expect(matchesFilterItem(value, "number", item(operator, target))).toBe(expected);
  });
});

describe("matchesFilterItem: date", () => {
  const cases: [GridFilterItem["operator"], unknown, GridFilterItem["value"], boolean][] = [
    ["on", "2026-11-09", "2026-11-09", true],
    ["on", new Date(2026, 10, 9, 15, 30), "2026-11-09", true],
    ["notOn", "2026-11-09", "2026-11-10", true],
    ["before", "2026-11-09", "2026-11-10", true],
    ["before", "2026-11-09", "2026-11-09", false],
    ["after", "2026-11-09", "2026-11-08", true],
    ["onOrBefore", "2026-11-09", "2026-11-09", true],
    ["onOrAfter", "2026-11-09", "2026-11-09", true],
    ["between", "2026-11-09", ["2026-11-01", "2026-11-30"], true],
    ["between", "2026-12-09", ["2026-11-01", "2026-11-30"], false],
    ["isEmpty", "", undefined, true],
  ];
  it.each(cases)("%s(%j, %j) is %s", (operator, value, target, expected) => {
    expect(matchesFilterItem(value, "date", item(operator, target))).toBe(expected);
  });
});

describe("matchesFilterItem: select and boolean", () => {
  it("handles select operators", () => {
    expect(matchesFilterItem("delayed", "select", item("is", "delayed"))).toBe(true);
    expect(matchesFilterItem("delayed", "select", item("isNot", "delayed"))).toBe(false);
    expect(matchesFilterItem("delayed", "select", item("isAnyOf", ["booked", "delayed"]))).toBe(true);
    expect(matchesFilterItem("delayed", "select", item("isNoneOf", ["booked", "delayed"]))).toBe(false);
    expect(matchesFilterItem(null, "select", item("isEmpty"))).toBe(true);
  });
  it("handles booleans", () => {
    expect(matchesFilterItem(true, "boolean", item("is", true))).toBe(true);
    expect(matchesFilterItem(false, "boolean", item("is", true))).toBe(false);
  });
});

describe("matchesFilterModel", () => {
  const row: Record<string, unknown> = { status: "delayed", weight: 500 };
  const types = { status: "select", weight: "number" } as const;
  const run = (model: Parameters<typeof matchesFilterModel>[0]) =>
    matchesFilterModel(model, (f) => row[f], (f) => types[f as keyof typeof types]);

  it("matches everything with no filters", () => {
    expect(run(EMPTY_FILTER_MODEL)).toBe(true);
  });
  it("joins with AND and OR", () => {
    const items: GridFilterItem[] = [
      { field: "status", operator: "is", value: "delayed" },
      { field: "weight", operator: "gt", value: 1000 },
    ];
    expect(run({ logic: "and", items })).toBe(false);
    expect(run({ logic: "or", items })).toBe(true);
  });
  it("ignores unfinished conditions and unknown fields", () => {
    expect(run({ logic: "and", items: [{ field: "status", operator: "is" }] })).toBe(true);
    expect(run({ logic: "and", items: [{ field: "nope", operator: "is", value: "x" }] })).toBe(true);
  });
});

describe("isFilterItemComplete", () => {
  it("needs a value except for valueless operators", () => {
    expect(isFilterItemComplete(item("contains"))).toBe(false);
    expect(isFilterItemComplete(item("contains", ""))).toBe(false);
    expect(isFilterItemComplete(item("isEmpty"))).toBe(true);
    expect(isFilterItemComplete(item("isAnyOf", []))).toBe(false);
    expect(isFilterItemComplete(item("isAnyOf", ["a"]))).toBe(true);
  });
});

describe("encodeGridRequest and gridRequestSchema", () => {
  const request: GridRequest = {
    page: 3,
    pageSize: 50,
    sort: [
      { field: "shippedOn", desc: true },
      { field: "customer", desc: false },
    ],
    filters: {
      logic: "or",
      items: [
        { field: "status", operator: "isAnyOf", value: ["booked", "delayed"] },
        { field: "weight", operator: "between", value: [10, null] },
      ],
    },
    search: "rotterdam",
  };

  it("round-trips through query parameters", () => {
    const params = new URLSearchParams(encodeGridRequest(request));
    const parsed = gridRequestSchema.parse(Object.fromEntries(params));
    expect(parsed).toEqual(request);
  });

  it("leaves out empty parts and drops unfinished filters", () => {
    const encoded = encodeGridRequest({
      page: 0,
      pageSize: 25,
      sort: [],
      filters: { logic: "and", items: [{ field: "status", operator: "is" }] },
      search: "",
    });
    expect(encoded).toEqual({ page: "0", pageSize: "25" });
  });

  it("applies defaults", () => {
    expect(gridRequestSchema.parse({})).toEqual({
      page: 0,
      pageSize: 25,
      sort: [],
      filters: EMPTY_FILTER_MODEL,
      search: "",
    });
  });

  it.each([
    [{ pageSize: "501" }],
    [{ page: "-1" }],
    [{ sort: "a:sideways" }],
    [{ sort: "a,b,c,d,e,f" }],
    [{ sort: "name:desc:junk" }],
    [{ sort: "name:" }],
    [{ sort: "a,,b" }],
    [{ sort: "x".repeat(65) }],
    [{ filters: "{not json" }],
    [{ filters: JSON.stringify({ items: [{ field: "a", operator: "drop table" }] }) }],
    [{ search: "x".repeat(201) }],
  ])("rejects %j", (input) => {
    expect(() => gridRequestSchema.parse(input)).toThrow();
  });
});

describe("parseFilterModel agrees with the zod schema", () => {
  const inputs: unknown[] = [
    { logic: "and", items: [] },
    {},
    { items: [{ field: "a", operator: "contains", value: "x" }] },
    { logic: "or", items: [{ id: "1", field: "a", operator: "isAnyOf", value: ["x", 1, null] }] },
    { logic: "xor", items: [] },
    { items: [{ field: "", operator: "is" }] },
    { items: [{ field: "a", operator: "nope" }] },
    { items: [{ field: "a", operator: "is", value: { nested: true } }] },
    { items: [{ field: "a", operator: "is", value: "x".repeat(501) }] },
    { items: Array.from({ length: 21 }, () => ({ field: "a", operator: "isEmpty" })) },
    null,
    "string",
    [],
  ];
  it.each(inputs.map((i) => [i]))("%j", (input) => {
    const zod = gridFilterModelSchema.safeParse(input);
    const plain = parseFilterModel(input);
    expect(plain !== null).toBe(zod.success);
    if (zod.success) expect(plain).toEqual(zod.data);
  });
});

describe("toDayKey", () => {
  it("keeps days and converts instants to local days", () => {
    expect(toDayKey("2026-11-09")).toBe("2026-11-09");
    expect(toDayKey(new Date(2026, 0, 5, 23, 0))).toBe("2026-01-05");
    expect(toDayKey("")).toBeNull();
    expect(toDayKey("not a date")).toBeNull();
  });

  it("refuses days that don't exist", () => {
    expect(toDayKey("2026-13-45")).toBeNull();
    expect(toDayKey("2026-02-30")).toBeNull();
    expect(toDayKey("2026-02-29")).toBeNull();
    expect(toDayKey("2026-00-10")).toBeNull();
    expect(toDayKey("2028-02-29")).toBe("2028-02-29");
    expect(toDayKey("0099-12-31")).toBe("0099-12-31");
  });
});

describe("isBlankValue and toFilterNumber", () => {
  it("treat whitespace as blank, the same on client and server", () => {
    expect(isBlankValue("  ")).toBe(true);
    expect(isBlankValue(0)).toBe(false);
    expect(toFilterNumber("  ")).toBeNull();
    expect(toFilterNumber(" 42 ")).toBe(42);
    expect(toFilterNumber("abc")).toBeNull();
    expect(matchesFilterItem(0, "number", item("eq", "  "))).toBe(false);
  });
});

describe("gridSortItemSchema", () => {
  it("refuses field names that would be ambiguous in the sort parameter", () => {
    expect(gridSortItemSchema.safeParse({ field: "a,b", desc: false }).success).toBe(false);
    expect(gridSortItemSchema.safeParse({ field: "a:b", desc: false }).success).toBe(false);
    expect(gridSortItemSchema.safeParse({ field: "a", desc: false }).success).toBe(true);
  });
});

it("every column type has a default operator", () => {
  for (const ops of Object.values(GRID_FILTER_OPERATORS)) expect(ops.length).toBeGreaterThan(0);
});
