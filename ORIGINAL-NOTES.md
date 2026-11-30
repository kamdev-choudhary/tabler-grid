# @kab/data-grid

The data grid for platform apps: one component for every list of records.

Built on **TanStack Table v9** (state and row models) and **TanStack Virtual** (only visible rows are rendered). The UI uses `@kab/ui`. Server data loads through **TanStack Query**, which the app provides.

## Features

| Area      | What you get                                                                                                                              |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Data      | Client-side (`rows`), server pages (`dataSource`), or infinite scroll (`paginationMode="infinite"`, client or server)                     |
| Sorting   | Click a header; Shift+click to sort by more columns. Numbers, dates, text and select labels sort correctly; empty values go last          |
| Filtering | Filter panel with operators per type: text, number, date, select, boolean. Several conditions, combined with AND or OR                    |
| Search    | One search box across searchable columns (text and select by default)                                                                     |
| Columns   | Show/hide, drag to reorder, resize (double-click resets), pin to start or end, per-column ⋮ menu                                          |
| Rows      | Checkbox selection with Shift ranges, bulk actions bar, detail panel per row, row click                                                   |
| Grouping  | Group by one or more columns with totals per group, expand or collapse all (client-side grids)                                            |
| Totals    | `aggregation` (sum, avg, min, max, count) in group rows and a summary row (client-side grids)                                             |
| Editing   | Double-click or Enter to edit by type, with validation and async save; a failed save is reverted and shows the error                      |
| Export    | CSV (UTF-8 with BOM) and Excel (`.xlsx`, typed cells): what's shown, the selection, or every matching row on a server grid (up to 10,000) |
| State     | Density, saved views (this browser), and the whole state in the URL (`syncUrl`)                                                           |
| Keyboard  | Arrows, Home/End, Ctrl+Home/End, PageUp/PageDown, Enter or F2 to edit, Space to select, Escape                                            |
| States    | Loading skeleton, error with retry, empty, and "no rows match" with clear filters                                                         |

## Client-side

```tsx
import { DataGrid, defineColumns } from "@kab/data-grid";

const columns = defineColumns<Booking>([
  { field: "ref", headerName: "Booking", pinned: "start" },
  { field: "status", type: "select", options: STATUS_OPTIONS },
  { field: "date", type: "date" },
  { field: "fare", type: "number", aggregation: "sum" },
]);

<DataGrid rows={bookings} columns={columns} getRowId={(b) => b.id} />;
```

## Server-side

The grid sends page, sort, filters and search (the contract is in `@kab/shared/grid`). The endpoint applies them with `runGridQuery` (`apps/api/src/lib/grid.ts`). Only the fields listed in the endpoint's column map can be sorted, filtered or searched, and values are always bound as SQL parameters.

```tsx
const source: GridServerSource<Booking> = {
  queryKey: ["bookings"],
  fetchRows: async (request, signal) =>
    (
      await api.get(ENDPOINTS.bookings, {
        params: encodeGridRequest(request),
        signal,
      })
    ).data,
};

<DataGrid
  dataSource={source}
  columns={columns}
  getRowId={(b) => b.id}
  stateKey="bookings"
  syncUrl
/>;
```

```ts
// API controller
const grid = gridRequestSchema.parse(request.query);
return runGridQuery(db.selectFrom("bookings as b").select([...]), grid, {
  columns: {
    ref: { sql: "b.ref", type: "text", search: true },
    fare: { sql: "b.fare", type: "number" },
    paid: { sql: sql`b.paid_at is not null`, type: "boolean" }, // expressions work too
  },
  defaultSort: [{ field: "date", desc: true }],
  tieBreaker: "b.id",
});
```

Invalidate the `queryKey` after a change to refresh the grid.

**Big tables:** the server counts matching rows only up to `GRID_COUNT_LIMIT` (10,000); beyond that the response has `rowCountCapped: true` and the footer shows "10,000+". Pages past 10,000 rows are refused (filters or search narrow it down), the same limit as exports. Mark never-null sort columns `notNull: true` (e.g. `created_at`): sorting them descending then matches a `(created_at desc, id desc)` index. The tie-breaker follows the first sort's direction.

On server grids, grouping, totals and Shift-range selection across pages are not available, because only one page is loaded. The selection keeps ids across pages.

## Column options

`field`, `headerName`, `description`, `type` (`text` default, `number`, `date`, `select`, `boolean`), `valueGetter`, `valueFormatter`, `renderCell`, `options`, `width`/`minWidth`/`maxWidth`, `align`, `pinned`, `hidden`, `sortable`, `filterable`, `searchable`, `hideable`, `resizable`, `pinnable`, `groupable`, `aggregation`, `editable` (boolean or function of the row), `validate`, `exportable`, `exportValue`. Every option is documented in `src/types/column.ts`.

Grid props are in `src/types/grid.ts`.

## Folder structure

```
src/
  index.ts                public API
  types/                  column.ts (GridColumn), grid.ts (props, state, data source)
  core/                   features.ts (TanStack registry), columns.ts, format.ts, filtering.ts,
                          use-data-grid.ts (puts it together), context.ts
  state/                  grid-state.ts (defaults, merging), use-grid-state.ts, url-state.ts,
                          use-saved-views.ts
  data/                   use-grid-data.ts (client, server pages, server infinite)
  editing/                use-cell-editing.ts, CellEditor.tsx
  export/                 collect.ts, csv.ts, excel.ts (writer loaded on demand), download.ts
  hooks/                  use-debounced-callback.ts
  utils/                  style.ts (widths, pinning), column-order.ts
  components/
    DataGrid.tsx          the component
    toolbar/              GridToolbar, SearchBox, ColumnsMenu, DensityMenu, ExportMenu, ViewsMenu, ActiveChips
    filters/              FilterPanel, FilterValueInput
    header/               HeaderRow, HeaderCell, ColumnMenu
    body/                 GridBody (virtualized, keyboard), GridRow, GridCell
    footer/               GridFooter (pagination), SummaryRow (totals), SelectionBar
    overlays/             GridOverlay (loading, error, empty, no results)
```

## Notes

- **Div-based markup:** rows are divs with ARIA grid roles (`grid`, `row`, `gridcell`), as in MUI and AG Grid. Virtualization and sticky pinned columns don't work with `<table>` markup. For this reason two lint rules about preferring native table tags are off for this package (`.oxlintrc.json`).
- **Tailwind:** class names are picked up through an `@source` line in `packages/ui/src/styles/globals.css`.
- **Excel export:** uses `write-excel-file`, imported only when someone exports.
