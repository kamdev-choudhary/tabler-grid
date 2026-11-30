// @vitest-environment jsdom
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
  // Counts of things get the number (for the plural) and its formatted text.
  exportAllFiltered: (count, formatted) => `Alle gefilterten (${formatted} ${count === 1 ? "Zeile" : "Zeilen"})`,
  exportCsv: "CSV",
  paginationRange: (from, to, total) => `${from}–${to} von ${total}`,
  operators: { contains: "enthält" },
};

function grid(props: Partial<DataGridProps<Row>> = {}) {
  const ui: ReactNode = (
    <DataGrid aria-label="Leute" rows={ROWS} columns={columns} getRowId={(r) => r.id} localeText={GERMAN} {...props} />
  );
  return render(ui);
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

  it("pluralises counts in the translation", async () => {
    const user = userEvent.setup();
    const { unmount } = grid();
    await user.click(screen.getByRole("button", { name: "Export" }));
    expect((await screen.findAllByText("Alle gefilterten (2 Zeilen)")).length).toBeGreaterThan(0);
    unmount();
    grid({ rows: ROWS.slice(0, 1) });
    await user.click(screen.getByRole("button", { name: "Export" }));
    expect((await screen.findAllByText("Alle gefilterten (1 Zeile)")).length).toBeGreaterThan(0);
  });

  it("English defaults use plural rules", () => {
    expect(DEFAULT_LOCALE_TEXT.rowCount(1, "1")).toBe("1 row");
    expect(DEFAULT_LOCALE_TEXT.rowCount(2, "2")).toBe("2 rows");
    expect(DEFAULT_LOCALE_TEXT.exportThisPage(1, "1")).toBe("This page (1 row)");
    expect(DEFAULT_LOCALE_TEXT.rowsLoaded(50, 1234, "50", "1,234")).toBe("50 of 1,234 rows loaded");
  });

  it("formats numbers in the grid's locale", () => {
    render(
      <DataGrid
        aria-label="Zahlen"
        locale="de-DE"
        rows={[{ id: "1", amount: 1234.5 }]}
        columns={defineColumns<{ id: string; amount: number }>([{ field: "amount", type: "number" }])}
        getRowId={(r) => r.id}
      />,
    );
    expect(screen.getByText("1.234,5")).toBeTruthy();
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

describe("search with a locale", () => {
  it("matches numbers as the grid shows them in that locale", async () => {
    const { render: r, screen: s, waitFor: w } = await import("@testing-library/react");
    const { default: userEvent } = await import("@testing-library/user-event");
    const { DataGrid: Grid } = await import("../src/index.ts");
    const user = userEvent.setup();
    r(
      <Grid
        aria-label="Amounts"
        locale="de-DE"
        rows={[
          { id: "1", amount: 1234.5 },
          { id: "2", amount: 99 },
        ]}
        columns={[{ field: "amount", headerName: "Amount", type: "number", searchable: true }]}
        getRowId={(row) => row.id}
      />,
    );
    await user.click(s.getByRole("button", { name: /search/i }));
    await user.type(s.getByRole("searchbox"), "1.234,5");
    await w(() => expect(s.queryByText("99")).toBeNull());
    expect(s.getByText("1.234,5")).toBeTruthy();
  });
});
