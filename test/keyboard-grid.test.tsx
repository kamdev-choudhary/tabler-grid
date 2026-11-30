// @vitest-environment jsdom
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import {
  actionsColumn,
  DataGrid,
  defineColumns,
  type DataGridProps,
} from "../src/index.ts";

type Row = { id: string; name: string; city: string; day: string; status: string };
const ROWS: Row[] = [
  { id: "1", name: "Ana", city: "Rotterdam", day: "2026-11-01", status: "open" },
  { id: "2", name: "Bo", city: "Hamburg", day: "2026-11-02", status: "done" },
  { id: "3", name: "Cy", city: "Rotterdam", day: "2026-11-03", status: "open" },
];
const columns = defineColumns<Row>([
  { field: "name", headerName: "Name", editable: true },
  { field: "city", headerName: "City" },
  { field: "day", headerName: "Day", type: "date", editable: true },
  {
    field: "status",
    headerName: "Status",
    type: "select",
    editable: true,
    options: [
      { value: "open", label: "Open" },
      { value: "done", label: "Done" },
    ],
  },
]);

function grid(props: Partial<DataGridProps<Row>> = {}) {
  return render(
    <DataGrid aria-label="People" rows={ROWS} columns={columns} getRowId={(r) => r.id} {...props} />,
  );
}

/** Everything inside the grid a Tab can land on. */
const tabStops = () =>
  [...screen.getByRole("grid").querySelectorAll<HTMLElement>("*")].filter((el) => el.tabIndex >= 0);
const cellAt = (row: number, col: number) =>
  screen.getByRole("grid").querySelector<HTMLElement>(`[data-row="${row}"][data-col="${col}"]`)!;
const active = () => document.activeElement as HTMLElement;

describe("roving tabindex", () => {
  it("has exactly one tab stop, even with checkboxes, toggles, menus and header buttons", () => {
    grid({
      checkboxSelection: true,
      renderDetailPanel: (r) => <p>{r.name}</p>,
      columns: defineColumns<Row>([
        actionsColumn<Row>({ label: (r) => r.name, items: () => [{ label: "Remove", onSelect() {} }] }),
        ...columns,
      ]),
    });
    expect(tabStops()).toHaveLength(1);
    expect(tabStops()[0]!.getAttribute("role")).toBe("gridcell");
  });

  it("Enter activates a cell's widget instead of opening the row; Escape returns to the cell", async () => {
    const user = userEvent.setup();
    const onRowClick = vi.fn();
    const onSelect = vi.fn();
    grid({
      checkboxSelection: true,
      onRowClick,
      columns: defineColumns<Row>([
        actionsColumn<Row>({ label: (r) => r.name, items: () => [{ label: "Remove", onSelect }] }),
        { field: "name", headerName: "Name" },
      ]),
    });
    act(() => cellAt(0, 1).focus()); // the checkbox column
    await user.keyboard("{Enter}");
    expect(within(cellAt(0, 1)).getByRole("checkbox")).toHaveProperty("checked", true);
    expect(onRowClick).not.toHaveBeenCalled();

    await user.keyboard("{Escape}"); // focus was on the checkbox
    expect(active()).toBe(cellAt(0, 1));

    await user.keyboard("{ArrowRight}{Enter}"); // the actions column opens its menu
    await user.click(await screen.findByRole("menuitem", { name: "Remove" }));
    expect(onSelect).toHaveBeenCalledOnce();
    expect(onRowClick).not.toHaveBeenCalled();

    await user.keyboard("{Escape}");
    expect(active()).toBe(cellAt(0, 2));
    await user.keyboard("{ArrowRight}{Enter}"); // a plain cell opens the row
    expect(onRowClick).toHaveBeenCalledWith(ROWS[0]);
  });

  it("keeps a tab stop when the active row or column goes away", async () => {
    const user = userEvent.setup();
    const { rerender } = grid();
    act(() => cellAt(0, 1).focus());
    await user.keyboard("{ArrowDown}{ArrowDown}{End}");
    expect(active()).toBe(cellAt(2, 4));

    rerender(<DataGrid aria-label="People" rows={ROWS.slice(0, 1)} columns={columns.slice(0, 2)} getRowId={(r) => r.id} />);
    expect(tabStops()).toEqual([cellAt(0, 2)]);
  });
});

describe("keyboard model", () => {
  it("moves from the first row into the header; Enter there sorts", async () => {
    const user = userEvent.setup();
    grid();
    act(() => cellAt(0, 2).focus());
    await user.keyboard("{ArrowUp}");
    const header = screen.getByRole("columnheader", { name: /City/ });
    expect(active()).toBe(header);
    expect(tabStops()).toEqual([header]);
    await user.keyboard("{Enter}");
    expect(header.getAttribute("aria-sort")).toBe("ascending");
    await user.keyboard("{ArrowDown}");
    expect(active()).toBe(cellAt(0, 2));
    expect(within(cellAt(0, 2)).getByText("Hamburg")).toBeTruthy();
  });

  it("opens a column's menu from its header with Alt+ArrowDown", async () => {
    const user = userEvent.setup();
    grid();
    act(() => cellAt(0, 1).focus());
    await user.keyboard("{ArrowUp}{Alt>}{ArrowDown}{/Alt}");
    expect(await screen.findByRole("menuitem", { name: /Sort ascending/ })).toBeTruthy();
  });

  it("expands and collapses group rows with ArrowRight and ArrowLeft", async () => {
    const user = userEvent.setup();
    grid({ initialState: { grouping: ["city"] } });
    const groupCell = screen
      .getByRole("grid")
      .querySelector("[data-group-toggle]")!
      .closest<HTMLElement>("[role=gridcell]")!;
    act(() => groupCell.focus());
    await user.keyboard("{ArrowRight}");
    expect(groupCell.querySelector("[data-group-toggle]")!.getAttribute("aria-expanded")).toBe("true");
    await user.keyboard("{ArrowLeft}");
    expect(groupCell.querySelector("[data-group-toggle]")!.getAttribute("aria-expanded")).toBe("false");
  });

  it("focuses a far cell once its row renders (Ctrl+End)", async () => {
    const user = userEvent.setup();
    const many = Array.from({ length: 400 }, (_, i) => ({ ...ROWS[0]!, id: String(i), name: `N${i}` }));
    grid({ rows: many, paginationMode: "infinite" });
    act(() => cellAt(0, 1).focus());
    await user.keyboard("{Control>}{End}{/Control}");
    await waitFor(() => expect(active()).toBe(cellAt(399, 4)));
    expect(active().closest("[role=row]")!.getAttribute("aria-rowindex")).toBe("401");
  });
});

describe("cell editor focus and saving", () => {
  it("Enter saves once and gives focus back to the cell", async () => {
    const user = userEvent.setup();
    const onCellEdit = vi.fn();
    grid({ onCellEdit });
    act(() => cellAt(0, 1).focus());
    await user.keyboard("{Enter}");
    const input = screen.getByDisplayValue("Ana");
    await user.clear(input);
    await user.type(input, "Anna{Enter}");
    expect(active()).toBe(cellAt(0, 1));
    expect(onCellEdit).toHaveBeenCalledOnce();
  });

  it("Escape saves nothing, even when the input then blurs, and refocuses the cell", async () => {
    const user = userEvent.setup();
    const onCellEdit = vi.fn();
    grid({ onCellEdit });
    await user.dblClick(screen.getByText("Bo"));
    const input = screen.getByDisplayValue("Bo");
    await user.type(input, "b{Escape}");
    expect(screen.queryByDisplayValue("Bob")).toBeNull();
    expect(active()).toBe(cellAt(1, 1));
    expect(onCellEdit).not.toHaveBeenCalled();
  });

  it("Tab saves and moves to the next cell", async () => {
    const user = userEvent.setup();
    const onCellEdit = vi.fn();
    grid({ onCellEdit });
    await user.dblClick(screen.getByText("Cy"));
    await user.type(screen.getByDisplayValue("Cy"), "d");
    await user.keyboard("{Tab}");
    expect(onCellEdit).toHaveBeenCalledWith(expect.objectContaining({ value: "Cyd" }));
    expect(onCellEdit).toHaveBeenCalledOnce();
    expect(active()).toBe(cellAt(2, 2));
  });

  it("doesn't save a date that wasn't changed", async () => {
    const user = userEvent.setup();
    const onCellEdit = vi.fn();
    const withDates = ROWS.map((r) => ({ ...r, day: new Date(2026, 10, 1) as unknown as string }));
    grid({ onCellEdit, rows: withDates });
    act(() => cellAt(0, 3).focus());
    await user.keyboard("{Enter}");
    expect(screen.getByDisplayValue("2026-11-01")).toBeTruthy();
    await user.keyboard("{Enter}");
    expect(onCellEdit).not.toHaveBeenCalled();
    expect(active()).toBe(cellAt(0, 3));
  });

  it("a select changed with the keyboard saves on Enter, not on the first change", async () => {
    const onCellEdit = vi.fn();
    grid({ onCellEdit });
    act(() => cellAt(0, 4).focus());
    fireEvent.keyDown(cellAt(0, 4), { key: "Enter" });
    const select = screen.getByRole("combobox", { name: "Edit Status" });
    fireEvent.keyDown(select, { key: "ArrowDown" });
    fireEvent.change(select, { target: { value: "done" } });
    expect(onCellEdit).not.toHaveBeenCalled();
    fireEvent.keyDown(select, { key: "Enter" });
    expect(onCellEdit).toHaveBeenCalledOnce();
    expect(onCellEdit).toHaveBeenCalledWith(expect.objectContaining({ value: "done", previous: "open" }));
  });

  it("a select picked with the pointer saves straight away", async () => {
    const user = userEvent.setup();
    const onCellEdit = vi.fn();
    grid({ onCellEdit });
    await user.dblClick(screen.getByText("Done"));
    await user.selectOptions(screen.getByRole("combobox", { name: "Edit Status" }), "open");
    expect(onCellEdit).toHaveBeenCalledOnce();
  });
});

describe("row clicks and editing", () => {
  it("double-click to edit doesn't open the row, and clicks in the editor don't either", async () => {
    const user = userEvent.setup();
    const onRowClick = vi.fn();
    grid({ onRowClick, onCellEdit: vi.fn() });
    await user.dblClick(screen.getByText("Ana"));
    const input = screen.getByDisplayValue("Ana");
    await user.click(input);
    await new Promise((r) => setTimeout(r, 350));
    expect(onRowClick).not.toHaveBeenCalled();
  });

  it("a single click on an editable cell still opens the row (after the double-click wait)", async () => {
    const user = userEvent.setup();
    const onRowClick = vi.fn();
    grid({ onRowClick, onCellEdit: vi.fn() });
    await user.click(screen.getByText("Ana"));
    await waitFor(() => expect(onRowClick).toHaveBeenCalledWith(ROWS[0]));
    await user.click(screen.getByText("Hamburg")); // not editable: right away
    expect(onRowClick).toHaveBeenLastCalledWith(ROWS[1]);
  });
});

describe("search box", () => {
  it("Escape cancels a search still waiting to apply, then closes and refocuses the button", async () => {
    const user = userEvent.setup();
    grid();
    await user.click(screen.getByRole("button", { name: "Search rows" }));
    await user.type(screen.getByRole("searchbox"), "ham{Escape}");
    await new Promise((r) => setTimeout(r, 400));
    expect(screen.getAllByRole("row")).toHaveLength(4); // header + 3 rows
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("searchbox")).toBeNull();
    expect(active()).toBe(screen.getByRole("button", { name: "Search rows" }));
  });
});
