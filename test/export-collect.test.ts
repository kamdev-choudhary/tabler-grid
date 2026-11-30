/** "Export all" on a server grid: every matching row, page by page, and cancellable. */
import { describe, expect, it, vi } from "vitest";
import { EMPTY_FILTER_MODEL, type GridRequest } from "../src/contract.ts";
import type { GridContextValue } from "../src/datagrid/core/use-data-grid.ts";
import { collectExport, MAX_EXPORT_ROWS } from "../src/datagrid/export/collect.ts";
import { listSource, type ListParams, type ListResponse } from "../src/index.ts";

type Row = { id: number };
const ALL: Row[] = Array.from({ length: 230 }, (_, id) => ({ id }));

/** A list endpoint that caps perPage at `cap`, optionally without meta.total. */
function endpoint(cap: number, withTotal: boolean, rows: Row[] = ALL) {
  return vi.fn(async (params: ListParams): Promise<ListResponse<Row>> => {
    const perPage = Math.min(Number(params.perPage), cap);
    const start = (Number(params.page) - 1) * perPage;
    const data = rows.slice(start, start + perPage);
    return withTotal ? { data, meta: { total: rows.length } } : { data };
  });
}

function grid(source: ReturnType<typeof listSource<Row>>): GridContextValue {
  const column = { field: "id", type: "number" as const };
  const leaf = { columnDef: { meta: { column } }, getSize: () => 80 };
  const request: GridRequest = { page: 0, pageSize: 25, sort: [], filters: EMPTY_FILTER_MODEL, search: "" };
  return {
    table: {
      getStartVisibleLeafColumns: () => [],
      getCenterVisibleLeafColumns: () => [leaf],
      getEndVisibleLeafColumns: () => [],
    },
    props: { dataSource: source },
    serverSide: true,
    data: { request, rows: [] },
    selection: { rows: [], ids: [] },
  } as unknown as GridContextValue;
}

describe("collectExport, scope all", () => {
  it.each([
    ["with meta.total", true],
    ["without meta.total", false],
  ])("fetches every row %s, even when the endpoint's perPage limit is lower", async (_, withTotal) => {
    const fetch = endpoint(40, withTotal as boolean);
    const table = await collectExport(grid(listSource({ fetch, maxPageSize: 100 })), "all");
    expect(table.rows.map(([id]) => id)).toEqual(ALL.map((r) => r.id));
  });

  it("fetches past the first page when the endpoint reports no total", async () => {
    const fetch = endpoint(100, false);
    const table = await collectExport(grid(listSource({ fetch, maxPageSize: 100 })), "all");
    expect(table.rows).toHaveLength(ALL.length);
    // Three pages of rows, then an empty one.
    expect(fetch).toHaveBeenCalledTimes(4);
  });

  it("stops at the known total without an extra request", async () => {
    const fetch = endpoint(100, true);
    await collectExport(grid(listSource({ fetch, maxPageSize: 100 })), "all");
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it("stops at MAX_EXPORT_ROWS", async () => {
    const many = Array.from({ length: MAX_EXPORT_ROWS + 50 }, (_, id) => ({ id }));
    const fetch = endpoint(500, false, many);
    const table = await collectExport(grid(listSource({ fetch, maxPageSize: 500 })), "all");
    expect(table.rows).toHaveLength(MAX_EXPORT_ROWS);
  });

  it("passes the signal on and stops when it aborts", async () => {
    const controller = new AbortController();
    const signals: AbortSignal[] = [];
    const fetch = vi.fn(async (_params: ListParams, signal: AbortSignal): Promise<ListResponse<Row>> => {
      signals.push(signal);
      controller.abort();
      return { data: ALL.slice(0, 10), meta: { total: ALL.length } };
    });
    await expect(
      collectExport(grid(listSource({ fetch, maxPageSize: 10 })), "all", controller.signal),
    ).rejects.toThrow();
    expect(signals).toEqual([controller.signal]);
  });
});
