// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { DataGrid, defineColumns, type DataGridProps } from "../src/index.ts";

type Row = { id: string; name: string; city: string; weight: number };
const ROWS: Row[] = [
  { id: "1", name: "Ana", city: "Rotterdam", weight: 30 },
  { id: "2", name: "Bo", city: "Hamburg", weight: 10 },
  { id: "3", name: "Cy", city: "Antwerp", weight: 20 },
];
const columns = defineColumns<Row>([
  { field: "name", headerName: "Name", editable: true },
  { field: "city", headerName: "City" },
  { field: "weight", headerName: "Weight", type: "number", editable: true, validate: (v) => (Number(v) > 0 ? null : "Too light") },
]);

function wrap(ui: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}
function grid(props: Partial<DataGridProps<Row>> = {}) {
  return wrap(<DataGrid aria-label="People" rows={ROWS} columns={columns} getRowId={(r) => r.id} {...props} />);
}
const names = () =>
  screen
    .getAllByRole("row")
    .map((row) => within(row).queryAllByRole("gridcell")[0]?.textContent)
    .filter(Boolean);

describe("DataGrid", () => {
  it("renders headers and rows", () => {
    grid();
    expect(screen.getByRole("grid", { name: "People" })).toBeTruthy();
    expect(screen.getByRole("columnheader", { name: /City/ })).toBeTruthy();
    expect(names()).toEqual(["Ana", "Bo", "Cy"]);
  });

  it("sorts when a header is clicked", async () => {
    const user = userEvent.setup();
    grid();
    const header = screen.getByRole("columnheader", { name: /Weight/ });
    await user.click(within(header).getByText("Weight"));
    await waitFor(() => expect(header.getAttribute("aria-sort")).toBe("ascending"));
    expect(names()).toEqual(["Bo", "Cy", "Ana"]);
  });

  it("starts from initialState", () => {
    grid({ initialState: { sorting: [{ id: "name", desc: true }] } });
    expect(names()).toEqual(["Cy", "Bo", "Ana"]);
  });

  it("filters with the search box", async () => {
    const user = userEvent.setup();
    grid();
    await user.click(screen.getByRole("button", { name: /search/i }));
    await user.type(screen.getByRole("searchbox"), "ham");
    await waitFor(() => expect(names()).toEqual(["Bo"]));
  });

  it("shows the empty state", () => {
    grid({ rows: [], emptyTitle: "No people yet" });
    expect(screen.getByText("No people yet")).toBeTruthy();
  });

  it("saves an edited cell", async () => {
    const user = userEvent.setup();
    const onCellEdit = vi.fn();
    grid({ onCellEdit });
    await user.dblClick(screen.getByText("Ana"));
    const input = screen.getByDisplayValue("Ana");
    await user.clear(input);
    await user.type(input, "Anna{Enter}");
    await waitFor(() =>
      expect(onCellEdit).toHaveBeenCalledWith(
        expect.objectContaining({ field: "name", value: "Anna", previous: "Ana" }),
      ),
    );
  });

  it("rejects a value that fails validation", async () => {
    const user = userEvent.setup();
    const onCellEdit = vi.fn();
    grid({ onCellEdit });
    await user.dblClick(screen.getByText("30"));
    const input = screen.getByDisplayValue("30");
    await user.clear(input);
    await user.type(input, "0{Enter}");
    expect(await screen.findByText("Too light")).toBeTruthy();
    expect(onCellEdit).not.toHaveBeenCalled();
  });

  it("shows the error of a failed save", async () => {
    const user = userEvent.setup();
    grid({
      onCellEdit: async () => {
        throw new Error("Server said no");
      },
    });
    await user.dblClick(screen.getByText("Bo"));
    const input = screen.getByDisplayValue("Bo");
    await user.clear(input);
    await user.type(input, "Bob{Enter}");
    expect(await screen.findByLabelText("Server said no")).toBeTruthy();
    expect(screen.getByText("Bo")).toBeTruthy(); // reverted
  });

  it("selects rows and shows bulk actions", async () => {
    const user = userEvent.setup();
    const onSelectionChange = vi.fn();
    grid({
      checkboxSelection: true,
      onSelectionChange,
      bulkActions: (selection) => <button type="button">Archive {selection.ids.length}</button>,
    });
    const checkboxes = screen.getAllByRole("checkbox");
    await user.click(checkboxes[1]!);
    expect(await screen.findByRole("button", { name: "Archive 1" })).toBeTruthy();
    expect(onSelectionChange).toHaveBeenLastCalledWith(expect.objectContaining({ ids: ["1"] }));
  });

  it("loads pages from a data source", async () => {
    const fetchRows = vi.fn(async () => ({ rows: ROWS.slice(0, 2), rowCount: 2 }));
    wrap(
      <DataGrid
        aria-label="Remote"
        dataSource={{ queryKey: ["people"], fetchRows }}
        columns={columns}
        getRowId={(r) => r.id}
      />,
    );
    await waitFor(() => expect(names()).toEqual(["Ana", "Bo"]));
    expect(fetchRows).toHaveBeenCalledWith(
      expect.objectContaining({ page: 0, pageSize: 25, search: "" }),
      expect.any(AbortSignal),
    );
  });
});
