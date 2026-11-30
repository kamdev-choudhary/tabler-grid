// @vitest-environment jsdom
import { act, render, renderHook, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useDataGrid } from "../src/datagrid/core/use-data-grid.ts";
import { useGridState } from "../src/datagrid/state/use-grid-state.ts";
import { useSavedViews } from "../src/datagrid/state/use-saved-views.ts";
import {
  DataGrid,
  defineColumns,
  type DataGridProps,
  type GridColumn,
  type GridSelection,
  type GridState,
} from "../src/index.ts";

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

const cells = (col = 0) =>
  screen
    .getAllByRole("row")
    .map((row) => within(row).queryAllByRole("gridcell")[col]?.textContent)
    .filter((t) => t !== undefined);

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

afterEach(() => {
  window.history.replaceState(null, "", "/");
  window.localStorage.clear();
});

describe("page clamp with controlled pagination", () => {
  it("doesn't loop, shows a page that exists and reports the correction once", async () => {
    const onStateChange = vi.fn();
    render(
      <DataGrid
        aria-label="g"
        columns={columns}
        getRowId={(r) => r.id}
        rows={ALL.slice(0, 3)}
        state={{ pagination: { pageIndex: 2, pageSize: 25 } }}
        onStateChange={onStateChange}
      />,
    );
    expect(cells()).toEqual(["Row 000", "Row 001", "Row 002"]);
    await waitFor(() => expect(onStateChange).toHaveBeenCalled());
    await sleep(20);
    expect(onStateChange).toHaveBeenCalledTimes(1);
    expect((onStateChange.mock.lastCall![0] as GridState).pagination.pageIndex).toBe(0);
  });
});

describe("selection callback", () => {
  it("doesn't loop when rows is a new array every render", async () => {
    let calls = 0;
    function App() {
      const [, setSel] = useState<unknown>(null);
      return (
        <DataGrid
          aria-label="g"
          columns={columns}
          getRowId={(r) => r.id}
          rows={ALL.filter(() => true)}
          onSelectionChange={(s) => {
            calls++;
            if (calls < 100) setSel(s);
          }}
        />
      );
    }
    render(<App />);
    await sleep(50);
    expect(calls).toBeLessThanOrEqual(2);
  });

  it("doesn't loop with inline columns while a search is active", async () => {
    let calls = 0;
    function App() {
      const [, setSel] = useState<unknown>(null);
      return (
        <DataGrid
          aria-label="g"
          columns={[{ field: "name" }, { field: "n", type: "number" }] as GridColumn<Row>[]}
          getRowId={(r) => r.id}
          rows={ALL}
          checkboxSelection
          initialState={{ search: "Row 00" }}
          onSelectionChange={(s) => {
            calls++;
            if (calls < 100) setSel(s);
          }}
        />
      );
    }
    render(<App />);
    await sleep(20);
    const before = calls;
    await userEvent.setup().click(within(screen.getAllByRole("row")[1]!).getByRole("checkbox"));
    await sleep(50);
    expect(calls - before).toBe(1);
    expect(calls).toBeLessThan(5);
  });

  it("doesn't loop with 'select all matching' and new server rows each render", async () => {
    let calls = 0;
    function App() {
      const [sel, setSel] = useState<GridSelection<Row> | null>(null);
      return (
        <>
          <output data-testid="count">{sel?.matchingCount ?? 0}</output>
          <DataGrid
            aria-label="g"
            columns={columns}
            getRowId={(r) => r.id}
            rows={ALL.slice(0, 25).map((r) => r)}
            rowCount={100}
            checkboxSelection
            selectAllMatching
            onSelectionChange={(s) => {
              calls++;
              if (calls < 100) setSel(s);
            }}
          />
        </>
      );
    }
    render(<App />);
    const user = userEvent.setup();
    await user.click(within(screen.getAllByRole("row")[1]!).getByRole("checkbox"));
    await user.click(screen.getByRole("button", { name: /Select all/ }));
    await sleep(50);
    expect(screen.getByTestId("count").textContent).toBe("100");
    expect(calls).toBeLessThan(10);
  });
});

describe("selection pruning (client rows)", () => {
  it("drops ids of deleted rows, keeps rows hidden by search", async () => {
    const onSelectionChange = vi.fn();
    const rows = ALL.slice(0, 5);
    const ui = (r: Row[], search = "") => (
      <DataGrid
        aria-label="g"
        columns={columns}
        getRowId={(x) => x.id}
        rows={r}
        checkboxSelection
        state={{ search }}
        onSelectionChange={onSelectionChange}
      />
    );
    const { rerender } = render(ui(rows));
    const user = userEvent.setup();
    await user.click(within(screen.getAllByRole("row")[1]!).getByRole("checkbox"));
    await user.click(within(screen.getAllByRole("row")[2]!).getByRole("checkbox"));
    await waitFor(() => expect(onSelectionChange.mock.lastCall![0].ids).toEqual(["0", "1"]));
    // Search hides row 1 but it still exists: still selected.
    rerender(ui(rows, "Row 000"));
    await sleep(20);
    expect(screen.queryByText("Row 001")).toBeNull();
    expect(onSelectionChange.mock.lastCall![0].ids).toEqual(["0", "1"]);
    // Row 1 deleted.
    rerender(ui(rows.filter((r) => r.id !== "1")));
    await waitFor(() => expect(onSelectionChange.mock.lastCall![0].ids).toEqual(["0"]));
    expect(onSelectionChange.mock.lastCall![0].rows.map((r: Row) => r.id)).toEqual(["0"]);
  });
});

describe("row selection updates", () => {
  it("applies two updates made in one event", () => {
    const { result } = renderHook(() =>
      useDataGrid<Row>({
        columns,
        getRowId: (r) => r.id,
        rows: ALL.slice(0, 5),
        checkboxSelection: true,
      }),
    );
    act(() => {
      result.current.table.getRow("1").toggleSelected(true);
      result.current.table.getRow("2").toggleSelected(true);
    });
    expect(result.current.selection.ids.sort()).toEqual(["1", "2"]);
  });
});

describe("locale", () => {
  it("is on the grid context", () => {
    const { result } = renderHook(() =>
      useDataGrid<Row>({ columns, getRowId: (r) => r.id, rows: [], locale: "de-DE" }),
    );
    expect(result.current.locale).toBe("de-DE");
  });
});

describe("empty strings sort last", () => {
  type P = { id: string; name: string };
  const people: P[] = [
    { id: "1", name: "Bo" },
    { id: "2", name: "" },
    { id: "3", name: "Ana" },
    { id: "4", name: "   " },
  ];
  const cols = defineColumns<P>([{ field: "name", headerName: "Name" }, { field: "id" }]);
  it.each([false, true])("desc=%s", (desc) => {
    render(
      <DataGrid
        aria-label="g"
        columns={cols}
        getRowId={(r) => r.id}
        rows={people}
        initialState={{ sorting: [{ id: "name", desc }] }}
      />,
    );
    const ids = cells(1);
    expect(ids.slice(0, 2)).toEqual(desc ? ["1", "3"] : ["3", "1"]);
    expect(new Set(ids.slice(2))).toEqual(new Set(["2", "4"]));
  });
});

describe("saved views", () => {
  it("saves without crypto.randomUUID (non-secure origins)", () => {
    const original = crypto.randomUUID;
    Object.defineProperty(crypto, "randomUUID", { value: undefined, configurable: true });
    try {
      const { result } = renderHook(() => useSavedViews("k"));
      act(() => result.current.save("Mine", { search: "x" }));
      expect(result.current.views).toHaveLength(1);
      expect(typeof result.current.views[0]!.id).toBe("string");
      expect(result.current.views[0]!.id.length).toBeGreaterThan(0);
    } finally {
      Object.defineProperty(crypto, "randomUUID", { value: original, configurable: true });
    }
  });

  it("follows stateKey: views of the old key are never written under the new one", () => {
    window.localStorage.setItem(
      "tablergrid.a.views",
      JSON.stringify([{ id: "1", name: "A view", state: {}, createdAt: "" }]),
    );
    const { result, rerender } = renderHook(({ k }) => useSavedViews(k), {
      initialProps: { k: "a" },
    });
    expect(result.current.views.map((v) => v.name)).toEqual(["A view"]);
    rerender({ k: "b" });
    expect(result.current.views).toEqual([]);
    act(() => result.current.save("B view", {}));
    const stored = JSON.parse(window.localStorage.getItem("tablergrid.b.views")!) as { name: string }[];
    expect(stored.map((v) => v.name)).toEqual(["B view"]);
  });
});

describe("state from columns that arrive later", () => {
  const options = (cols: readonly GridColumn<Row>[], extra = {}) => ({
    columns: cols,
    pageSizeOptions: [25, 50],
    checkboxSelection: false,
    detailPanel: false,
    syncUrl: false,
    ...extra,
  });

  it("keeps initialState and URL state for columns that arrive after mount", () => {
    window.history.replaceState(
      null,
      "",
      `/?grid=${encodeURIComponent(JSON.stringify({ filters: { logic: "and", items: [{ field: "n", operator: "gt", value: 5 }] } }))}`,
    );
    const { result, rerender } = renderHook(({ cols }) =>
      useGridState(
        options(cols, {
          initialState: { sorting: [{ id: "name", desc: true }] },
          stateKey: "grid",
          syncUrl: true,
        }),
      ),
      { initialProps: { cols: [] as GridColumn<Row>[] } },
    );
    expect(result.current.state.sorting).toEqual([]);
    rerender({ cols: columns });
    expect(result.current.state.sorting).toEqual([{ id: "name", desc: true }]);
    expect(result.current.state.filters.items).toEqual([{ field: "n", operator: "gt", value: 5 }]);
    expect(result.current.start.sorting).toEqual([{ id: "name", desc: true }]);
  });

  it("doesn't clobber what people changed since", () => {
    const { result, rerender } = renderHook(({ cols }) => useGridState(options(cols)), {
      initialProps: { cols: columns.slice(0, 1) },
    });
    act(() => result.current.set("density", "compact"));
    rerender({ cols: columns });
    expect(result.current.state.density).toBe("compact");
  });
});

describe("SSR hydration", () => {
  it("first render uses the defaults; the URL is applied before paint", () => {
    window.history.replaceState(null, "", `/?g=${encodeURIComponent(JSON.stringify({ search: "abc" }))}`);
    const seen: string[] = [];
    const { result } = renderHook(() => {
      const api = useGridState({
        columns,
        pageSizeOptions: [25],
        checkboxSelection: false,
        detailPanel: false,
        stateKey: "g",
        syncUrl: true,
      });
      seen.push(api.state.search);
      return api;
    });
    expect(seen[0]).toBe("");
    expect(result.current.state.search).toBe("abc");
  });

  it("hydrates server markup without a mismatch when the URL has state", async () => {
    const App = () => (
      <DataGrid aria-label="g" columns={columns} getRowId={(r) => r.id} rows={ALL.slice(0, 3)} stateKey="h" syncUrl />
    );
    const html = renderToString(<App />); // URL has no state yet: what the server sees
    window.history.replaceState(null, "", `/?h=${encodeURIComponent(JSON.stringify({ search: "Row 001" }))}`);
    const container = document.createElement("div");
    container.innerHTML = html;
    document.body.appendChild(container);
    const onRecoverableError = vi.fn();
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      await act(async () => {
        hydrateRoot(container, <App />, { onRecoverableError });
      });
      expect(onRecoverableError).not.toHaveBeenCalled();
      expect(errors.mock.calls.map((c) => String(c[0])).filter((m) => /hydrat/i.test(m))).toEqual([]);
      expect(within(container).getAllByRole("row").length).toBe(2); // header + Row 001
    } finally {
      errors.mockRestore();
      container.remove();
    }
  });
});

describe("cell editing", () => {
  type P = { id: string; name: string };
  const people: P[] = [{ id: "1", name: "Ana" }];
  const cols = defineColumns<P>([{ field: "name", headerName: "Name", editable: true }]);
  const nameCell = () => within(screen.getAllByRole("row")[1]!).getAllByRole("gridcell")[0]!;

  it("a slow earlier save that fails late doesn't clobber a later one", async () => {
    const user = userEvent.setup();
    let call = 0;
    const onCellEdit = vi.fn(async () => {
      call++;
      if (call === 1) {
        await sleep(100);
        throw new Error("first failed");
      }
    });
    render(<DataGrid aria-label="g" rows={people} columns={cols} getRowId={(r) => r.id} onCellEdit={onCellEdit} />);
    await user.dblClick(screen.getByText("Ana"));
    let input = screen.getByDisplayValue("Ana");
    await user.clear(input);
    await user.type(input, "X{Enter}");
    await user.dblClick(screen.getByText("X"));
    input = screen.getByDisplayValue("X");
    await user.clear(input);
    await user.type(input, "Y{Enter}");
    await sleep(150);
    expect(nameCell().textContent).toBe("Y");
    expect(screen.queryByLabelText("first failed")).toBeNull();
  });

  it("keeps the saved value while rows change identity during the save", async () => {
    const user = userEvent.setup();
    let resolve!: () => void;
    const onCellEdit = vi.fn(() => new Promise<void>((r) => (resolve = r)));
    const ui = () => (
      <DataGrid aria-label="g" rows={[...people]} columns={cols} getRowId={(r) => r.id} onCellEdit={onCellEdit} />
    );
    const { rerender } = render(ui());
    await user.dblClick(screen.getByText("Ana"));
    const input = screen.getByDisplayValue("Ana");
    await user.clear(input);
    await user.type(input, "Zed{Enter}");
    rerender(ui());
    expect(nameCell().textContent).toBe("Zed");
    await act(async () => resolve());
    rerender(ui());
    expect(nameCell().textContent).toBe("Zed");
    // The app's rows catch up: the row's own value takes over.
    rerender(
      <DataGrid aria-label="g" rows={[{ id: "1", name: "Zed!" }]} columns={cols} getRowId={(r) => r.id} onCellEdit={onCellEdit} />,
    );
    await waitFor(() => expect(nameCell().textContent).toBe("Zed!"));
  });
});
