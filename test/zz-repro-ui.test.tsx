// @vitest-environment jsdom
import { act, render, screen, waitFor, within, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { DataGrid, defineColumns, type DataGridProps } from "../src/index.ts";

type Row = { id: string; name: string; city: string; weight: number };
const ROWS: Row[] = Array.from({ length: 30 }, (_, i) => ({
  id: String(i + 1),
  name: `N${i + 1}`,
  city: i % 2 ? "Hamburg" : "Rotterdam",
  weight: i,
}));
const columns = defineColumns<Row>([
  { field: "name", headerName: "Name", editable: true },
  { field: "city", headerName: "City" },
  { field: "weight", headerName: "Weight", type: "number" },
]);
function grid(props: Partial<DataGridProps<Row>> = {}) {
  return render(
    <DataGrid aria-label="People" rows={ROWS} columns={columns} getRowId={(r) => r.id} {...props} />,
  );
}

describe("repro", () => {
  it("row checkboxes are tab stops (roving tabindex broken)", () => {
    grid({ checkboxSelection: true });
    const boxes = screen.getAllByRole("checkbox", { name: "Select row" });
    console.log("row checkboxes", boxes.length, "tabIndex", boxes.map((b) => b.tabIndex).slice(0, 3));
    const tabbableCells = document.querySelectorAll('[role="gridcell"][tabindex="0"]');
    console.log("tabbable cells", tabbableCells.length);
  });

  it("aria-rowindex restarts on page 2", async () => {
    const user = userEvent.setup();
    grid({ pagination: true, initialState: { pagination: { pageIndex: 0, pageSize: 10 } } } as never);
    await user.click(screen.getByRole("button", { name: "Next page" }));
    const rows = screen.getAllByRole("row");
    console.log("rowcount", screen.getByRole("grid").getAttribute("aria-rowcount"), "first body rowindex", rows[1]?.getAttribute("aria-rowindex"), rows[1]?.textContent);
  });

  it("no tabbable cell after rows shrink below active row", async () => {
    const user = userEvent.setup();
    const { rerender } = grid();
    const cell = screen.getByText("N5").closest('[role="gridcell"]') as HTMLElement;
    act(() => cell.focus());
    rerender(<DataGrid aria-label="People" rows={ROWS.slice(0, 3)} columns={columns} getRowId={(r) => r.id} />);
    const tabbable = document.querySelectorAll('[role="gridcell"][tabindex="0"]');
    console.log("tabbable after shrink", tabbable.length);
    void user;
  });

  it("focus after Escape in editor", async () => {
    const user = userEvent.setup();
    grid();
    const cell = screen.getByText("N1").closest('[role="gridcell"]') as HTMLElement;
    act(() => cell.focus());
    await user.keyboard("{Enter}");
    const input = await screen.findByDisplayValue("N1");
    expect(document.activeElement).toBe(input);
    await user.keyboard("{Escape}");
    console.log("active after escape:", document.activeElement?.tagName, document.activeElement?.getAttribute("role"));
    await user.dblClick(screen.getByText("N2"));
    const input2 = await screen.findByDisplayValue("N2");
    await user.type(input2, "x{Enter}");
    console.log("active after enter:", document.activeElement?.tagName, document.activeElement?.getAttribute("role"));
  });

  it("clicking inside editor fires onRowClick", async () => {
    const user = userEvent.setup();
    const onRowClick = vi.fn();
    grid({ onRowClick });
    await user.dblClick(screen.getByText("N1"));
    onRowClick.mockClear();
    const input = await screen.findByDisplayValue("N1");
    await user.click(input);
    console.log("onRowClick calls from editor click", onRowClick.mock.calls.length);
  });

  it("search Escape during debounce", async () => {
    const user = userEvent.setup();
    grid();
    await user.click(screen.getByRole("button", { name: /search/i }));
    const box = screen.getByRole("searchbox") as HTMLInputElement;
    await user.type(box, "ham");
    await user.keyboard("{Escape}");
    console.log("after escape value=", JSON.stringify(box.value));
    await new Promise((r) => setTimeout(r, 400));
    const b2 = screen.queryByRole("searchbox") as HTMLInputElement | null;
    console.log("after 400ms value=", JSON.stringify(b2?.value), "rows", screen.getAllByRole("row").length);
  });

  it("search escape when empty loses focus", async () => {
    const user = userEvent.setup();
    grid();
    await user.click(screen.getByRole("button", { name: /search/i }));
    await user.keyboard("{Escape}");
    console.log("focus after closing search:", document.activeElement?.tagName);
  });

  it("export menu items CSV vs Excel names", async () => {
    const user = userEvent.setup();
    grid();
    await user.click(screen.getByRole("button", { name: "Export" }));
    const items = await screen.findAllByRole("menuitem");
    console.log("export items", items.map((i) => i.textContent?.trim() + " | name=" + (i.getAttribute("aria-label") ?? "")));
  });

  it("aria-rowcount with summary/overlay", () => {
    grid({ rows: [] });
    const rg = screen.getAllByRole("rowgroup");
    console.log("empty rowgroup children roles", rg.map((r) => [...r.children].map((c) => c.getAttribute("role"))));
  });
});
