// @vitest-environment jsdom
import { act, render, renderHook, screen, waitFor, within } from "@testing-library/react";
import { useLayoutEffect, useState } from "react";
import { describe, expect, it, vi } from "vitest";
import type { GridPage, GridRequest } from "../src/contract.ts";
import { useServerData } from "../src/datagrid/data/use-server-data.ts";
import { DataGrid, defineColumns, type DataGridProps } from "../src/index.ts";

type Row = { id: string; name: string; n: number };
const ALL: Row[] = Array.from({ length: 100 }, (_, i) => ({
  id: String(i),
  name: `Row ${String(i).padStart(3, "0")}`,
  n: i,
}));
const columns = defineColumns<Row>([
  { field: "name", headerName: "Name" },
  { field: "n", headerName: "N", type: "number" },
]);

function serve(request: GridRequest, rows: Row[] = ALL): GridPage<Row> {
  const start = request.page * request.pageSize;
  return { rows: rows.slice(start, start + request.pageSize), rowCount: rows.length };
}

const firstCell = () =>
  screen
    .getAllByRole("row")
    .map((row) => within(row).queryAllByRole("gridcell")[0]?.textContent)
    .filter(Boolean);

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const baseRequest: GridRequest = {
  page: 0,
  pageSize: 25,
  sort: [],
  filters: { logic: "and", items: [] },
  search: "",
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe("controlled state that is passed inline", () => {
  it("asks once per request when controlled pagination is inline (no request loop)", async () => {
    let calls = 0;
    function App() {
      const [req, setReq] = useState<GridRequest | null>(null);
      const page = serve({ ...baseRequest, page: req?.page ?? 0 });
      return (
        <DataGrid
          aria-label="g"
          columns={columns}
          getRowId={(r) => r.id}
          rows={page.rows}
          rowCount={page.rowCount}
          state={{ pagination: { pageIndex: req?.page ?? 0, pageSize: 25 } }}
          onRequestChange={(r) => {
            calls++;
            if (calls < 50) setReq(r);
          }}
        />
      );
    }
    render(<App />);
    await sleep(100);
    expect(calls).toBe(1);
    expect(firstCell()[0]).toBe("Row 000");
  });

  it("works with the useGridQuery-style pattern (inline sorting + filters)", async () => {
    const requests: GridRequest[] = [];
    function App() {
      const [request, setRequest] = useState<GridRequest | null>(null);
      const page = request ? serve(request) : { rows: [], rowCount: 0 };
      return (
        <DataGrid
          aria-label="g"
          columns={columns}
          getRowId={(r) => r.id}
          rows={page.rows}
          rowCount={page.rowCount}
          state={{ sorting: [], filters: { logic: "and", items: [] }, search: "" }}
          onRequestChange={(r) => {
            requests.push(r);
            if (requests.length < 50) setRequest(r);
          }}
        />
      );
    }
    render(<App />);
    await sleep(100);
    expect(requests).toHaveLength(1);
  });
});

describe("controlled infinite mode", () => {
  it("asks for page 0 when a list key comes back", async () => {
    const requests: string[] = [];
    let setSearch!: (s: string) => void;
    function App() {
      const [search, _setSearch] = useState("");
      setSearch = _setSearch;
      const [rows, setRows] = useState<Row[]>([]);
      const [count, setCount] = useState(0);
      const [loading, setLoading] = useState(false);
      return (
        <DataGrid
          aria-label="g"
          columns={columns}
          getRowId={(r) => r.id}
          paginationMode="infinite"
          pageSizeOptions={[10]}
          rows={rows}
          rowCount={count}
          loading={loading}
          state={{ search }}
          onRequestChange={(request) => {
            requests.push(`${request.search}:${request.page}`);
            setLoading(true);
            setTimeout(() => {
              const src = request.search ? [] : ALL;
              const page = src.slice(request.page * 10, request.page * 10 + 10);
              setRows((all) => (request.page === 0 ? page : [...all, ...page]));
              setCount(src.length);
              setLoading(false);
            }, 5);
          }}
        />
      );
    }
    render(<App />);
    await waitFor(() => expect(requests).toContain(":1"));
    await sleep(50);
    act(() => setSearch("zzz"));
    await waitFor(() => expect(requests).toContain("zzz:0"));
    await sleep(50);
    const before = requests.length;
    act(() => setSearch(""));
    await waitFor(() => expect(requests.length).toBeGreaterThan(before));
    expect(requests[before]).toBe(":0");
  });
});

describe("dataSource errors", () => {
  it("pages: a failed page stops fetching, keeps the rows and exposes the error", async () => {
    let fail = false;
    let setP!: (n: number) => void;
    function App() {
      const [p, _setP] = useState(0);
      setP = _setP;
      return (
        <DataGrid
          aria-label="g"
          columns={columns}
          getRowId={(r) => r.id}
          state={{ pagination: { pageIndex: p, pageSize: 25 } }}
          dataSource={{
            fetchRows: async (r) => {
              if (fail) throw new Error("boom");
              return serve(r);
            },
          }}
        />
      );
    }
    render(<App />);
    await waitFor(() => expect(firstCell()[0]).toBe("Row 000"));
    fail = true;
    act(() => setP(1));
    await waitFor(() => expect(screen.getByRole("grid").getAttribute("aria-busy")).toBeNull());
    expect(firstCell()[0]).toBe("Row 000");
  });

  it("pages: refetch after an error retries exactly the failed page", async () => {
    let fail = false;
    const fetchRows = vi.fn(async (r: GridRequest) => {
      if (fail) throw new Error("boom");
      return serve(r);
    });
    const { result, rerender } = renderHook(
      ({ page }: { page: number }) =>
        useServerData<Row>({
          source: { fetchRows },
          request: { ...baseRequest, page },
          infinite: false,
        }),
      { initialProps: { page: 0 } },
    );
    await waitFor(() => expect(result.current.page?.rows[0]?.name).toBe("Row 000"));
    fail = true;
    rerender({ page: 1 });
    await waitFor(() => expect(result.current.error).toBeInstanceOf(Error));
    expect(result.current.isFetching).toBe(false);
    expect(result.current.isPlaceholder).toBe(true);
    expect(result.current.rows[0]?.name).toBe("Row 000"); // still on screen
    fail = false;
    act(() => result.current.refetch());
    await waitFor(() => expect(result.current.page?.rows[0]?.name).toBe("Row 025"));
    expect(result.current.error).toBeNull();
    expect(fetchRows.mock.calls.map(([r]) => r.page)).toEqual([0, 1, 1]);
  });

  it("infinite: a failed next page is reported, and refetch retries that page", async () => {
    let failPage: number | null = 1;
    const fetchRows = vi.fn(async (r: GridRequest) => {
      if (r.page === failPage) throw new Error("next failed");
      return serve(r);
    });
    const { result } = renderHook(() =>
      useServerData<Row>({ source: { fetchRows }, request: baseRequest, infinite: true }),
    );
    await waitFor(() => expect(result.current.rows).toHaveLength(25));
    act(() => result.current.fetchNextPage());
    await waitFor(() => expect(result.current.error).toBeInstanceOf(Error));
    expect(result.current.isFetching).toBe(false);
    expect(result.current.isFetchingNextPage).toBe(false);
    expect(result.current.rows).toHaveLength(25);
    failPage = null;
    act(() => result.current.refetch());
    await waitFor(() => expect(result.current.rows).toHaveLength(50));
    expect(result.current.error).toBeNull();
    expect(fetchRows.mock.calls.map(([r]) => r.page)).toEqual([0, 1, 1]);
  });
});

describe("dataSource generations", () => {
  it("never caches an old generation's answer as fresh", async () => {
    // The old answer lands after the new key committed but before effects ran: resolved from
    // a layout effect, with the key change outside act so passive effects run in a later task.
    const prev = (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT;
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = false;
    try {
      const first = deferred<GridPage<Row>>();
      const fetchRows = vi.fn((request: GridRequest) =>
        fetchRows.mock.calls.length === 1
          ? first.promise
          : Promise.resolve(serve(request, ALL.map((r) => ({ ...r, name: `New ${r.n}` })))),
      );
      let bump!: () => void;
      let latest!: ReturnType<typeof useServerData<Row>>;
      function Resolver({ version }: { version: number }) {
        useLayoutEffect(() => {
          if (version === 1) first.resolve(serve(baseRequest));
        }, [version]);
        return null;
      }
      function Host({ version }: { version: number }) {
        latest = useServerData<Row>({
          source: { fetchRows, key: version },
          request: baseRequest,
          infinite: false,
        });
        return null;
      }
      function App() {
        const [version, setVersion] = useState(0);
        bump = () => setVersion(1);
        return (
          <>
            <Host version={version} />
            <Resolver version={version} />
          </>
        );
      }
      render(<App />);
      await waitFor(() => expect(fetchRows).toHaveBeenCalledTimes(1));
      setTimeout(() => bump(), 0);
      await waitFor(() => expect(latest.page?.rows[0]?.name).toBe("New 0"));
      expect(fetchRows).toHaveBeenCalledTimes(2);
    } finally {
      (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = prev;
    }
  });

  it("infinite: a key bump keeps the loaded rows on screen until page 0 arrives", async () => {
    let gate: ReturnType<typeof deferred<void>> | null = null;
    const fetchRows = vi.fn(async (request: GridRequest) => {
      if (gate) await gate.promise;
      return serve(request);
    });
    function App({ version }: { version: number }) {
      return (
        <DataGrid
          aria-label="g"
          columns={columns}
          getRowId={(r) => r.id}
          paginationMode="infinite"
          dataSource={{ fetchRows, key: version }}
        />
      );
    }
    const { rerender } = render(<App version={0} />);
    await waitFor(() => expect(firstCell()[0]).toBe("Row 000"));
    gate = deferred<void>();
    rerender(<App version={1} />);
    await sleep(20);
    expect(firstCell()[0]).toBe("Row 000"); // no skeleton, rows stay
    const g = gate;
    gate = null;
    await act(async () => g.resolve());
    await waitFor(() => expect(fetchRows.mock.calls.length).toBeGreaterThanOrEqual(3));
    expect(firstCell()[0]).toBe("Row 000");
  });
});

describe("server page clamp", () => {
  it("goes to the last page when rowCount shrinks under the current page", async () => {
    let total = 100;
    const requests: number[] = [];
    function App({ version }: { version: number }) {
      return (
        <DataGrid
          aria-label="g"
          columns={columns}
          getRowId={(r) => r.id}
          initialState={{ pagination: { pageIndex: 3, pageSize: 25 } }}
          dataSource={{
            key: version,
            fetchRows: async (r) => {
              requests.push(r.page);
              return serve(r, ALL.slice(0, total));
            },
          }}
        />
      );
    }
    const { rerender } = render(<App version={0} />);
    await waitFor(() => expect(firstCell()[0]).toBe("Row 075"));
    total = 50;
    rerender(<App version={1} />);
    await waitFor(() => expect(firstCell()[0]).toBe("Row 025"));
    expect(requests).toEqual([3, 3, 1]);
  });

  it("controlled server rows: reports the clamped page through state", async () => {
    const onStateChange = vi.fn();
    const props: Partial<DataGridProps<Row>> = {
      rows: [],
      rowCount: 40,
      initialState: { pagination: { pageIndex: 4, pageSize: 25 } },
      onStateChange,
    };
    const onRequestChange = vi.fn();
    render(
      <DataGrid
        aria-label="g"
        columns={columns}
        getRowId={(r) => r.id}
        {...props}
        onRequestChange={onRequestChange}
      />,
    );
    await waitFor(() =>
      expect(onRequestChange).toHaveBeenLastCalledWith(expect.objectContaining({ page: 1 })),
    );
    expect(onStateChange.mock.lastCall![0].pagination.pageIndex).toBe(1);
  });
});
