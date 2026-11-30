// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";
import { mergeLocaleText } from "../src/datagrid/core/locale-text.ts";
import {
  DataGrid,
  DEFAULT_LOCALE_TEXT,
  defineColumns,
  type DataGridProps,
  type GridLocaleTextOverrides,
} from "../src/index.ts";

type Row = { id: string; name: string; active: boolean };
const ROWS: Row[] = [
  { id: "1", name: "Ana", active: true },
  { id: "2", name: "Bo", active: false },
];
const columns = defineColumns<Row>([
  { field: "name", headerName: "Name" },
  { field: "active", headerName: "Aktiv", type: "boolean" },
]);

const GERMAN: GridLocaleTextOverrides = {
  yes: "Ja",
  no: "Nein",
  emptyTitle: "Noch nichts da",
  searchRows: "Zeilen durchsuchen",
  filters: "Filter",
  rowsPerPage: "Zeilen pro Seite",
  pageOf: (page, count) => `Seite ${page} von ${count}`,
  paginationRange: (from, to, total) => `${from}–${to} von ${total}`,
  operators: { contains: "enthält" },
};

function grid(props: Partial<DataGridProps<Row>> = {}) {
  const client = new QueryClient();
  const ui: ReactNode = (
    <DataGrid aria-label="Leute" rows={ROWS} columns={columns} getRowId={(r) => r.id} localeText={GERMAN} {...props} />
  );
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

describe("localeText", () => {
  it("translates booleans in cells", () => {
    grid();
    const cells = screen.getAllByRole("gridcell").map((c) => c.textContent);
    expect(cells).toContain("Ja");
    expect(cells).toContain("Nein");
  });

  it("translates the toolbar and footer", () => {
    grid();
    expect(screen.getByRole("button", { name: "Zeilen durchsuchen" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Filter" })).toBeTruthy();
    expect(screen.getByText("Seite 1 von 1")).toBeTruthy();
    expect(screen.getByText("1–2 von 2")).toBeTruthy();
    expect(screen.getAllByText("Zeilen pro Seite").length).toBeGreaterThan(0);
  });

  it("translates the empty state, and the prop still wins", () => {
    const { unmount } = grid({ rows: [] });
    expect(screen.getByText("Noch nichts da")).toBeTruthy();
    unmount();
    grid({ rows: [], emptyTitle: "Leer" });
    expect(screen.getByText("Leer")).toBeTruthy();
  });

  it("searches booleans by their translated words", async () => {
    const user = userEvent.setup();
    grid({ columns: defineColumns<Row>([{ field: "name" }, { field: "active", type: "boolean", searchable: true }]) });
    await user.click(screen.getByRole("button", { name: "Zeilen durchsuchen" }));
    await user.type(screen.getByRole("searchbox"), "nein");
    await waitFor(() => {
      const rows = screen.getAllByRole("row").filter((r) => within(r).queryAllByRole("gridcell").length > 0);
      expect(rows.map((r) => within(r).getAllByRole("gridcell")[0]?.textContent)).toEqual(["Bo"]);
    });
  });

  it("merges operators and aggregations key by key", () => {
    const text = mergeLocaleText({ operators: { contains: "enthält" }, aggregations: { sum: "Summe" } });
    expect(text.operators.contains).toBe("enthält");
    expect(text.operators.equals).toBe(DEFAULT_LOCALE_TEXT.operators.equals);
    expect(text.aggregations.sum).toBe("Summe");
    expect(text.aggregations.avg).toBe("Average");
    expect(mergeLocaleText(undefined)).toBe(DEFAULT_LOCALE_TEXT);
  });
});
