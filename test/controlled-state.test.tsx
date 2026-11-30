// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { DataGrid, defineColumns, type GridSortItem, type GridState } from "../src/index.ts";

type Row = { id: string; name: string; weight: number };
const ROWS: Row[] = [
  { id: "1", name: "Ana", weight: 30 },
  { id: "2", name: "Bo", weight: 10 },
  { id: "3", name: "Cy", weight: 20 },
];
const columns = defineColumns<Row>([
  { field: "name", headerName: "Name" },
  { field: "weight", headerName: "Weight", type: "number" },
]);

const names = () =>
  screen
    .getAllByRole("row")
    .map((row) => within(row).queryAllByRole("gridcell")[0]?.textContent)
    .filter(Boolean);

function Wrapper({ children }: { children: React.ReactNode }) {
  const [client] = useState(() => new QueryClient());
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

const clickHeader = async (label: string) => {
  const header = screen.getByRole("columnheader", { name: new RegExp(label) });
  await userEvent.setup().click(within(header).getByText(label));
};

describe("controlled state", () => {
  it("reports a sort but shows the app's sort until the app takes it", async () => {
    const onStateChange = vi.fn();
    render(
      <DataGrid
        aria-label="People"
        rows={ROWS}
        columns={columns}
        getRowId={(r) => r.id}
        state={{ sorting: [] }}
        onStateChange={onStateChange}
      />,
      { wrapper: Wrapper },
    );
    await clickHeader("Weight");
    await waitFor(() => expect(onStateChange).toHaveBeenCalled());
    const next = onStateChange.mock.lastCall![0] as GridState;
    expect(next.sorting).toEqual([{ id: "weight", desc: false }]);
    expect(names()).toEqual(["Ana", "Bo", "Cy"]);
  });

  it("sorts once the app passes the new state back", async () => {
    function App() {
      const [sorting, setSorting] = useState<GridSortItem[]>([]);
      return (
        <>
          <output data-testid="sorting">{JSON.stringify(sorting)}</output>
          <DataGrid
            aria-label="People"
            rows={ROWS}
            columns={columns}
            getRowId={(r) => r.id}
            state={{ sorting }}
            onStateChange={(s) => setSorting(s.sorting)}
          />
        </>
      );
    }
    render(<App />, { wrapper: Wrapper });
    await clickHeader("Weight");
    await waitFor(() => expect(names()).toEqual(["Bo", "Cy", "Ana"]));
    expect(screen.getByTestId("sorting").textContent).toBe('[{"id":"weight","desc":false}]');
  });

  it("follows the app when it changes a controlled key", async () => {
    function App() {
      const [desc, setDesc] = useState(false);
      return (
        <>
          <button type="button" onClick={() => setDesc(true)}>
            Heaviest first
          </button>
          <DataGrid
            aria-label="People"
            rows={ROWS}
            columns={columns}
            getRowId={(r) => r.id}
            state={{ sorting: [{ id: "weight", desc }] }}
          />
        </>
      );
    }
    render(<App />, { wrapper: Wrapper });
    expect(names()).toEqual(["Bo", "Cy", "Ana"]);
    await userEvent.setup().click(screen.getByRole("button", { name: "Heaviest first" }));
    expect(names()).toEqual(["Ana", "Cy", "Bo"]);
  });

  it("keeps uncontrolled keys inside the grid and still reports them", async () => {
    const onStateChange = vi.fn();
    render(
      <DataGrid
        aria-label="People"
        rows={ROWS}
        columns={columns}
        getRowId={(r) => r.id}
        state={{ search: "" }}
        onStateChange={onStateChange}
      />,
      { wrapper: Wrapper },
    );
    await clickHeader("Name");
    await clickHeader("Name"); // descending
    await waitFor(() => expect(names()).toEqual(["Cy", "Bo", "Ana"]));
    expect((onStateChange.mock.lastCall![0] as GridState).sorting).toEqual([{ id: "name", desc: true }]);
  });

  it("works with initialState for the keys it doesn't control", () => {
    render(
      <DataGrid
        aria-label="People"
        rows={ROWS}
        columns={columns}
        getRowId={(r) => r.id}
        initialState={{ sorting: [{ id: "name", desc: true }] }}
        state={{ density: "compact" }}
      />,
      { wrapper: Wrapper },
    );
    expect(names()).toEqual(["Cy", "Bo", "Ana"]);
  });
});
