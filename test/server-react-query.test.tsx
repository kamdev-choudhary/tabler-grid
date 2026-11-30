// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";
import { EMPTY_FILTER_MODEL, type GridPage, type GridRequest } from "../src/contract.ts";
import { useGridQuery } from "../src/react-query.ts";

const request = (page: number): GridRequest => ({
  page,
  pageSize: 10,
  sort: [],
  filters: EMPTY_FILTER_MODEL,
  search: "",
});

describe("useGridQuery placeholder rows", () => {
  function setup() {
    const pending = new Map<string, (page: GridPage<string>) => void>();
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    const hook = renderHook(
      ({ tenant }: { tenant: string }) =>
        useGridQuery<string>({
          queryKey: ["rows", tenant],
          queryFn: (r) =>
            new Promise((resolve) => pending.set(`${tenant}:${r.page}`, resolve)),
        }),
      { wrapper, initialProps: { tenant: "a" } },
    );
    const answer = async (key: string) => {
      await waitFor(() => expect(pending.has(key)).toBe(true));
      await act(async () => pending.get(key)!({ rows: [key], rowCount: 30 }));
      await waitFor(() => expect(hook.result.current.gridProps.rows).toEqual([key]));
    };
    return { hook, answer };
  }

  it("keeps the previous page on screen while the next page of the same list loads", async () => {
    const { hook, answer } = setup();
    act(() => hook.result.current.gridProps.onRequestChange(request(0)));
    await answer("a:0");
    act(() => hook.result.current.gridProps.onRequestChange(request(1)));
    expect(hook.result.current.gridProps.rows).toEqual(["a:0"]);
    await answer("a:1");
  });

  it("doesn't show another base key's rows (a tenant switch) while loading", async () => {
    const { hook, answer } = setup();
    act(() => hook.result.current.gridProps.onRequestChange(request(0)));
    await answer("a:0");
    hook.rerender({ tenant: "b" });
    expect(hook.result.current.gridProps.rows).toEqual([]);
    expect(hook.result.current.gridProps.loading).toBe(true);
    await answer("b:0");
  });
});
