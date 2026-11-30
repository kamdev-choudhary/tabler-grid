// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import type { GridPage, GridRequest } from "../src/contract.ts";
import { DataGrid, defineColumns, type DataGridProps } from "../src/index.ts";
import { useGridQuery } from "../src/react-query.ts";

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

/** A pretend API: sorts by n, pages. */
function serve(request: GridRequest): GridPage<Row> {
  const sorted = request.sort[0]?.desc ? [...ALL].reverse() : ALL;
  const start = request.page * request.pageSize;
  return { rows: sorted.slice(start, start + request.pageSize), rowCount: ALL.length };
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

const grid = (props: Partial<DataGridProps<Row>>) =>
  render(<DataGrid aria-label="Rows" columns={columns} getRowId={(r) => r.id} {...props} />);

describe("dataSource (built-in loading, no data library)", () => {
  it("loads a page and reuses cached pages", async () => {
    const user = userEvent.setup();
    const fetchRows = vi.fn(async (request: GridRequest) => serve(request));
    grid({ dataSource: { fetchRows } });

    await waitFor(() => expect(firstCell()[0]).toBe("Row 000"));
    await user.click(screen.getByRole("button", { name: "Next page" }));
    await waitFor(() => expect(firstCell()[0]).toBe("Row 025"));
    await user.click(screen.getByRole("button", { name: "Previous page" }));
    await waitFor(() => expect(firstCell()[0]).toBe("Row 000"));
    expect(fetchRows).toHaveBeenCalledTimes(2); // page 0 came from the cache
  });

  it("keeps the previous page on screen while the next loads", async () => {
    const user = userEvent.setup();
    const pending = deferred<GridPage<Row>>();
    let calls = 0;
    grid({
      dataSource: {
        fetchRows: async (request) => (++calls === 1 ? serve(request) : pending.promise),
      },
    });
    await waitFor(() => expect(firstCell()[0]).toBe("Row 000"));
    await user.click(screen.getByRole("button", { name: "Next page" }));
    expect(firstCell()[0]).toBe("Row 000");
    await act(async () => pending.resolve(serve({ ...baseRequest, page: 1 })));
    await waitFor(() => expect(firstCell()[0]).toBe("Row 025"));
  });

  it("aborts a request that's no longer wanted, and ignores its late answer", async () => {
    const user = userEvent.setup();
    const slow = deferred<GridPage<Row>>();
    const signals: AbortSignal[] = [];
    let calls = 0;
    grid({
      dataSource: {
        fetchRows: async (request, signal) => {
          signals.push(signal);
          calls++;
          if (calls === 2) return slow.promise; // page 1: slow
          return serve(request);
        },
      },
    });
    await waitFor(() => expect(firstCell()[0]).toBe("Row 000"));
    await user.click(screen.getByRole("button", { name: "Next page" })); // slow
    await user.click(screen.getByRole("button", { name: "Next page" })); // page 2, fast
    await waitFor(() => expect(firstCell()[0]).toBe("Row 050"));
    expect(signals[1]!.aborted).toBe(true);
    await act(async () => slow.resolve(serve({ ...baseRequest, page: 1 })));
    expect(firstCell()[0]).toBe("Row 050");
  });

  it("loads again when key changes", async () => {
    const fetchRows = vi.fn(async (request: GridRequest) => serve(request));
    function App() {
      const [version, setVersion] = useState(0);
      return (
        <>
          <button type="button" onClick={() => setVersion((v) => v + 1)}>
            Saved
          </button>
          <DataGrid
            aria-label="Rows"
            columns={columns}
            getRowId={(r) => r.id}
            dataSource={{ fetchRows, key: version }}
          />
        </>
      );
    }
    const user = userEvent.setup();
    render(<App />);
    await waitFor(() => expect(fetchRows).toHaveBeenCalledTimes(1));
    await user.click(screen.getByRole("button", { name: "Saved" }));
    await waitFor(() => expect(fetchRows).toHaveBeenCalledTimes(2));
  });

  it("doesn't load again when the source object is recreated", async () => {
    const fetchRows = vi.fn(async (request: GridRequest) => serve(request));
    const { rerender } = grid({ dataSource: { fetchRows } });
    await waitFor(() => expect(firstCell()[0]).toBe("Row 000"));
    rerender(
      <DataGrid aria-label="Rows" columns={columns} getRowId={(r) => r.id} dataSource={{ fetchRows }} />,
    );
    await new Promise((r) => setTimeout(r, 20));
    expect(fetchRows).toHaveBeenCalledTimes(1);
  });

  it("shows an error and loads again on Try again", async () => {
    const user = userEvent.setup();
    let fail = true;
    grid({
      dataSource: {
        fetchRows: async (request) => {
          if (fail) throw new Error("Server is down");
          return serve(request);
        },
      },
    });
    expect(await screen.findByText("Server is down")).toBeTruthy();
    fail = false;
    await user.click(screen.getByRole("button", { name: /Try again/ }));
    await waitFor(() => expect(firstCell()[0]).toBe("Row 000"));
  });

  it("sends the sort to the server", async () => {
    const user = userEvent.setup();
    const fetchRows = vi.fn(async (request: GridRequest) => serve(request));
    grid({ dataSource: { fetchRows } });
    await waitFor(() => expect(firstCell()[0]).toBe("Row 000"));
    const header = screen.getAllByRole("columnheader").find((h) => within(h).queryByText("N"))!;
    await user.click(within(header).getByText("N"));
    await user.click(within(header).getByText("N"));
    await waitFor(() => expect(firstCell()[0]).toBe("Row 099"));
    expect(fetchRows).toHaveBeenLastCalledWith(
      expect.objectContaining({ sort: [{ field: "n", desc: true }], page: 0 }),
      expect.any(AbortSignal),
    );
  });

  it("appends pages in infinite mode", async () => {
    const fetchRows = vi.fn(async (request: GridRequest) => serve(request));
    grid({ dataSource: { fetchRows }, paginationMode: "infinite" });
    await waitFor(() => expect(fetchRows).toHaveBeenCalledWith(expect.objectContaining({ page: 1 }), expect.anything()));
    expect(fetchRows.mock.calls.map(([r]) => r.page)).toEqual(expect.arrayContaining([0, 1]));
    expect(new Set(fetchRows.mock.calls.map(([r]) => r.page)).size).toBe(fetchRows.mock.calls.length);
  });
});

const baseRequest: GridRequest = {
  page: 0,
  pageSize: 25,
  sort: [],
  filters: { logic: "and", items: [] },
  search: "",
};

describe("controlled server rows (rows + rowCount, any data library)", () => {
  function App({ onRequest }: { onRequest?: (r: GridRequest) => void }) {
    const [page, setPage] = useState<GridPage<Row>>({ rows: [], rowCount: 0 });
    const [loading, setLoading] = useState(true);
    return (
      <DataGrid
        aria-label="Rows"
        columns={columns}
        getRowId={(r) => r.id}
        rows={page.rows}
        rowCount={page.rowCount}
        loading={loading}
        onRequestChange={(request) => {
          onRequest?.(request);
          setLoading(true);
          setTimeout(() => {
            setPage(serve(request));
            setLoading(false);
          }, 5);
        }}
      />
    );
  }

  it("asks for pages and shows rows as given", async () => {
    const user = userEvent.setup();
    const onRequest = vi.fn();
    render(<App onRequest={onRequest} />);
    await waitFor(() => expect(firstCell()[0]).toBe("Row 000"));
    expect(screen.getByText(/1–25 of 100/)).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Next page" }));
    await waitFor(() => expect(firstCell()[0]).toBe("Row 025"));
    expect(onRequest).toHaveBeenLastCalledWith(expect.objectContaining({ page: 1, pageSize: 25 }));
  });

  it("doesn't sort the rows itself", async () => {
    const user = userEvent.setup();
    const onRequest = vi.fn();
    render(<App onRequest={onRequest} />);
    await waitFor(() => expect(firstCell()[0]).toBe("Row 000"));
    const header = screen.getAllByRole("columnheader").find((h) => within(h).queryByText("N"))!;
    await user.click(within(header).getByText("N"));
    await user.click(within(header).getByText("N"));
    await waitFor(() =>
      expect(onRequest).toHaveBeenLastCalledWith(expect.objectContaining({ sort: [{ field: "n", desc: true }] })),
    );
    await waitFor(() => expect(firstCell()[0]).toBe("Row 099"));
  });

  it("asks for the next page in infinite mode and stops at rowCount", async () => {
    const requests: number[] = [];
    function Infinite() {
      const [rows, setRows] = useState<Row[]>([]);
      const [loading, setLoading] = useState(false);
      return (
        <DataGrid
          aria-label="Rows"
          columns={columns}
          getRowId={(r) => r.id}
          paginationMode="infinite"
          rows={rows}
          rowCount={30}
          loading={loading}
          onRequestChange={(request) => {
            requests.push(request.page);
            setLoading(true);
            setTimeout(() => {
              const page = serve({ ...request, pageSize: 20 }).rows.filter((r) => r.n < 30);
              setRows((all) => (request.page === 0 ? page : [...all, ...page]));
              setLoading(false);
            }, 5);
          }}
        />
      );
    }
    render(<Infinite />);
    await waitFor(() => expect(requests).toContain(1));
    await new Promise((r) => setTimeout(r, 50));
    expect(requests.filter((p) => p >= 2)).toEqual([]);
  });

  it("offers Try again only when the app can reload", async () => {
    const { unmount } = grid({ rows: [], rowCount: 0, error: new Error("Nope") });
    expect(screen.getByText("Nope")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Try again/ })).toBeNull();
    unmount();
    const onRefresh = vi.fn();
    grid({ rows: [], rowCount: 0, error: new Error("Nope"), onRefresh });
    await userEvent.setup().click(screen.getByRole("button", { name: /Try again/ }));
    expect(onRefresh).toHaveBeenCalled();
  });
});

describe("client rows", () => {
  it("calls onRefresh from Try again", async () => {
    const onRefresh = vi.fn();
    grid({ rows: [], error: new Error("Couldn't load"), onRefresh });
    await userEvent.setup().click(screen.getByRole("button", { name: /Try again/ }));
    expect(onRefresh).toHaveBeenCalled();
  });
});

describe("tablergrid/react-query", () => {
  it("drives a server grid from a query", async () => {
    const user = userEvent.setup();
    const queryFn = vi.fn(async (request: GridRequest) => serve(request));
    function App() {
      const { gridProps } = useGridQuery({ queryKey: ["rows"], queryFn });
      return <DataGrid {...gridProps} aria-label="Rows" columns={columns} getRowId={(r) => r.id} />;
    }
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <App />
      </QueryClientProvider>,
    );
    await waitFor(() => expect(firstCell()[0]).toBe("Row 000"));
    await user.click(screen.getByRole("button", { name: "Next page" }));
    await waitFor(() => expect(firstCell()[0]).toBe("Row 025"));
    await act(async () => {
      await client.invalidateQueries({ queryKey: ["rows"] });
    });
    expect(queryFn.mock.calls.length).toBeGreaterThanOrEqual(3);
  });
});
