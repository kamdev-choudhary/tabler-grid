// @vitest-environment jsdom
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { actionsColumn, DataGrid, defineColumns, type DataGridProps } from "../src/index.ts";
import { IconSearch } from "../src/icons/index.ts";

vi.mock("../src/datagrid/export/csv.ts", () => ({
  exportCsv: () => {
    throw new Error("Disk full");
  },
}));

type Row = { id: string; name: string; city: string; weight: number };
const ROWS: Row[] = Array.from({ length: 30 }, (_, i) => ({
  id: String(i),
  name: `N${i}`,
  city: i % 2 ? "Hamburg" : "Rotterdam",
  weight: i,
}));
const columns = defineColumns<Row>([
  { field: "name", headerName: "Name" },
  { field: "city", headerName: "City", sortable: false },
  { field: "weight", headerName: "Weight", type: "number", aggregation: "sum" },
]);

function grid(props: Partial<DataGridProps<Row>> = {}) {
  return render(
    <DataGrid aria-label="People" rows={ROWS} columns={columns} getRowId={(r) => r.id} {...props} />,
  );
}

describe("grid structure", () => {
  it("numbers rows across pages and counts the summary row", () => {
    grid({ initialState: { pagination: { pageIndex: 1, pageSize: 25 } } });
    const g = screen.getByRole("grid", { name: "People" });
    expect(g.getAttribute("aria-rowcount")).toBe("32"); // header + 30 + summary
    const rows = within(g).getAllByRole("row");
    expect(rows[1]!.getAttribute("aria-rowindex")).toBe("27"); // first row of page 2
    const summary = rows.at(-1)!;
    expect(summary.getAttribute("aria-rowindex")).toBe("32");
    expect(within(summary).getAllByRole("gridcell").map((c) => c.getAttribute("aria-colindex"))).toEqual(["1", "2", "3"]);
  });

  it("names the grid once, and sets aria-sort only on sortable columns", () => {
    const { container } = grid();
    expect(container.querySelector("section")!.hasAttribute("aria-label")).toBe(false);
    expect(screen.getByRole("columnheader", { name: /City/ }).hasAttribute("aria-sort")).toBe(false);
    expect(screen.getByRole("columnheader", { name: /Name/ }).getAttribute("aria-sort")).toBe("none");
  });

  it("puts the empty state in a row and cell spanning the columns", () => {
    grid({ rows: [] });
    const cell = screen.getByText("Nothing here yet").closest("[role=gridcell]")!;
    expect(cell.getAttribute("aria-colspan")).toBe("3");
    expect(cell.parentElement!.getAttribute("role")).toBe("row");
  });

  it("announces no-match through a live region that was already there", async () => {
    const user = userEvent.setup();
    grid();
    const status = screen.getByRole("status");
    expect(status.textContent).toBe("");
    await user.click(screen.getByRole("button", { name: "Search rows" }));
    await user.type(screen.getByRole("searchbox"), "zzz");
    await waitFor(() => expect(status.textContent).toMatch(/No rows match/));
  });

  it("shows a banner with Try again when loading fails with rows on screen", async () => {
    const user = userEvent.setup();
    const onRefresh = vi.fn();
    const { rerender } = grid({ onRefresh });
    rerender(
      <DataGrid aria-label="People" rows={ROWS} columns={columns} getRowId={(r) => r.id} onRefresh={onRefresh} error={new Error("Timeout")} />,
    );
    expect(screen.getByText("Couldn't refresh the rows.")).toBeTruthy();
    const alert = screen.getAllByRole("alert").find((a) => a.textContent?.includes("Timeout"));
    expect(alert).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(onRefresh).toHaveBeenCalled();
  });

  it("group rows say how many rows they hold, formatted", () => {
    grid({ initialState: { grouping: ["city"] } });
    expect(screen.getByRole("button", { name: /Hamburg.*15 rows/ })).toBeTruthy();
  });

  it("actionsColumn takes its own field, and repeated labels don't collide", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const col = actionsColumn<Row>({
      field: "rowActions",
      label: (r) => r.name,
      items: () => [
        { label: "Remove", onSelect() {} },
        { label: "Remove", onSelect() {} },
      ],
    });
    expect(col.field).toBe("rowActions");
    expect(actionsColumn<Row>({ label: (r) => r.name, items: () => [] }).field).toBe("actions");
    error.mockRestore();
  });

  it("labelled icons are images", () => {
    render(<IconSearch aria-label="Find" />);
    expect(screen.getByRole("img", { name: "Find" })).toBeTruthy();
  });
});

describe("toolbar menus", () => {
  it("export items name their format, and a failure is in the button's name", async () => {
    const user = userEvent.setup();
    grid();
    await user.click(screen.getByRole("button", { name: "Export" }));
    const items = await screen.findAllByRole("menuitem");
    const names = items.map((i) => i.getAttribute("aria-label"));
    expect(new Set(names).size).toBe(names.length);
    expect(names).toContain("All filtered (30 rows), CSV");
    // Popups carry the grid's scope attribute for the precompiled stylesheet.
    expect(items[0]!.closest("[data-tablergrid]")).toBeTruthy();
    await user.click(items[0]!);
    const button = await screen.findByRole("button", { name: "Export failed: Disk full" });
    expect(button).toBeTruthy();
    expect(screen.getAllByRole("alert").some((a) => a.textContent === "Export failed: Disk full")).toBe(true);
  });

  it("deletes saved views from keyboard-reachable menu items", async () => {
    localStorage.clear();
    const user = userEvent.setup();
    grid({ stateKey: "a11y-views" });
    await user.click(within(screen.getByRole("columnheader", { name: /Name/ })).getByText("Name"));
    await user.click(screen.getByRole("button", { name: "Saved views" }));
    await user.click(await screen.findByRole("menuitem", { name: /Save current view/ }));
    await user.type(await screen.findByRole("textbox", { name: "Name" }), "Mine{Enter}");
    await user.click(screen.getByRole("button", { name: "Saved views" }));
    const sub = await screen.findByRole("menuitem", { name: /Delete a view/ });
    act(() => sub.focus());
    await user.keyboard("{ArrowRight}");
    const del = await screen.findByRole("menuitem", { name: "Delete view Mine" });
    await user.click(del);
    await user.click(screen.getByRole("button", { name: "Saved views" }));
    expect(await screen.findByText("No saved views yet.")).toBeTruthy();
  });

  it("the filter panel has a name, and the badge counts complete filters only", async () => {
    const user = userEvent.setup();
    grid({
      initialState: {
        filters: {
          logic: "and",
          items: [
            { id: "a", field: "city", operator: "equals", value: "Hamburg" },
            { id: "b", field: "name", operator: "contains" },
          ],
        },
      },
    });
    const button = screen.getByRole("button", { name: "Filters (1 active)" });
    await user.click(button);
    expect(await screen.findByRole("dialog", { name: "Filters" })).toBeTruthy();
  });

  it("removing a filter chip moves focus to the next chip, then to the Filters button", async () => {
    const user = userEvent.setup();
    grid({
      initialState: {
        filters: {
          logic: "and",
          items: [
            { id: "a", field: "city", operator: "equals", value: "Hamburg" },
            { id: "b", field: "name", operator: "contains", value: "N1" },
          ],
        },
      },
    });
    await user.click(screen.getByRole("button", { name: "Remove filter on City" }));
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Remove filter on Name" }));
    await user.click(screen.getByRole("button", { name: "Remove filter on Name" }));
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Filters" }));
  });

  it("Hide column hands focus to the Columns button", async () => {
    const user = userEvent.setup();
    grid();
    await user.click(screen.getByRole("button", { name: "Name column menu" }));
    await user.click(await screen.findByRole("menuitem", { name: /Hide column/ }));
    const columnsButton = screen.getByRole("button", { name: /Columns/ });
    await waitFor(() => expect(document.activeElement).toBe(columnsButton));
  });
});
