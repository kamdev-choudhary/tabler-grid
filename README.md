# tablergrid

[![npm](https://img.shields.io/npm/v/tablergrid)](https://www.npmjs.com/package/tablergrid)
[![CI](https://github.com/kamdev-choudhary/tablergrid/actions/workflows/ci.yml/badge.svg)](https://github.com/kamdev-choudhary/tablergrid/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/npm/l/tablergrid)](LICENSE)

A data grid for React. Give it rows and columns, and people get sorting, filtering, search, column controls, selection, grouping, totals, inline editing, CSV and Excel export, saved views and server-side data, with a spreadsheet-like keyboard.

Built on [TanStack Table v9](https://tanstack.com/table), [TanStack Virtual](https://tanstack.com/virtual) and [Base UI](https://base-ui.com), styled with Tailwind CSS using the shadcn/ui color tokens.

**[Documentation and live demos](https://kamdev-choudhary.github.io/tablergrid/)** · [Playground](https://kamdev-choudhary.github.io/tablergrid/playground)

[![tablergrid](https://raw.githubusercontent.com/kamdev-choudhary/tablergrid/main/site/public/og.png)](https://kamdev-choudhary.github.io/tablergrid/)

## Features

- **Find rows**: sort by several columns, filter with typed operators and AND/OR logic, search across columns, with active filters shown as chips.
- **Arrange columns**: show, hide, reorder, resize and pin to either side.
- **Work with rows**: checkbox selection with bulk actions (including "all matching" on the server), row actions, detail panels and click handlers.
- **Summarize**: group by any column, with sum, average, min, max and count totals.
- **Edit**: inline cell editing with validation, one `onCellEdit` callback.
- **Export**: CSV and Excel, for the page, the selection or every matching row.
- **Remember**: saved views, state in the URL, or fully controlled state.
- **Scale**: virtualized rows, with paged, infinite-scroll or lazy (load blocks as you scroll) pagination.
- **Server data**: one `fetchRows` function, or bring your own loader (TanStack Query, SWR and others). A Drizzle ORM adapter and zod schemas cover the API side.
- **Keyboard and screen readers**: arrow-key cell navigation and ARIA grid roles.
- **Localize**: locale-aware number and date formats, and every UI string can be translated.

## Install

```sh
pnpm add tablergrid
# or: npm install tablergrid
```

Requires `react` and `react-dom` 19 or later. Optional, only for the entry points that use them: `zod` 4, `drizzle-orm` and `@tanstack/react-query` 5. The grid needs no data library or provider.

## Styles

With Tailwind CSS v4:

```css
@import "tailwindcss";
@import "tablergrid/tailwind.css";
@import "tablergrid/theme.css"; /* skip if your app already has shadcn tokens */
```

Without Tailwind:

```tsx
import "tablergrid/styles.css";
```

The grid uses the shadcn/ui color tokens (`--background`, `--primary` and so on), so it follows your theme and dark mode. See [Styling](https://kamdev-choudhary.github.io/tablergrid/docs/styling).

## Quick start

```tsx
import { DataGrid, defineColumns } from "tablergrid";

type Shipment = { id: string; status: string; shippedOn: string; freight: number };

const STATUS_OPTIONS = [
  { value: "pending", label: "Pending" },
  { value: "in-transit", label: "In transit" },
  { value: "delivered", label: "Delivered" },
];

const columns = defineColumns<Shipment>([
  { field: "id", headerName: "Shipment", pinned: "start" },
  { field: "status", type: "select", options: STATUS_OPTIONS },
  { field: "shippedOn", type: "date" },
  { field: "freight", type: "number", aggregation: "sum", editable: true },
]);

export function Shipments({ shipments }: { shipments: Shipment[] }) {
  return (
    <DataGrid
      rows={shipments}
      columns={columns}
      getRowId={(s) => s.id}
      checkboxSelection
      stateKey="shipments" // turns on saved views
    />
  );
}
```

Column `type` (`text`, `number`, `date`, `select` or `boolean`) picks the filter operators, the editor, alignment and formatting. See [Columns](https://kamdev-choudhary.github.io/tablergrid/docs/columns) and [Column options](https://kamdev-choudhary.github.io/tablergrid/docs/column-options).

## Server-side data

Pass a `dataSource` and the grid loads, caches and cancels pages itself:

```tsx
import { DataGrid, encodeGridRequest, type GridServerSource } from "tablergrid";

const source: GridServerSource<Shipment> = {
  fetchRows: async (request, signal) => {
    const params = new URLSearchParams(encodeGridRequest(request));
    const res = await fetch(`/api/shipments?${params}`, { signal });
    if (!res.ok) throw new Error("Couldn't load shipments.");
    return res.json(); // { rows: Shipment[], rowCount: number }
  },
};

<DataGrid dataSource={source} columns={columns} getRowId={(s) => s.id} />;
```

On the API, parse the request with `gridRequestSchema` from `tablergrid/zod`. With Drizzle ORM, `gridQuery` from `tablergrid/drizzle` applies the sort, filters, search and page for you, with the same results as a client-side grid:

```ts
import { gridRequestSchema } from "tablergrid/zod";
import { gridQuery, toGridPage } from "tablergrid/drizzle";

const request = gridRequestSchema.parse(Object.fromEntries(url.searchParams));
const q = gridQuery(request, { columns, tieBreaker: shipments.id });
const rows = await db.select().from(shipments).where(q.where).orderBy(...q.orderBy).limit(q.limit).offset(q.offset);
```

To load data with your own tools instead, pass `rows` with `rowCount` and handle `onRequestChange`. Guides: [Server-side data](https://kamdev-choudhary.github.io/tablergrid/docs/server-data), [Drizzle](https://kamdev-choudhary.github.io/tablergrid/docs/drizzle), [TanStack Query](https://kamdev-choudhary.github.io/tablergrid/docs/tanstack-query), [SWR](https://kamdev-choudhary.github.io/tablergrid/docs/swr), [Next.js App Router](https://kamdev-choudhary.github.io/tablergrid/docs/nextjs-app-router), [Lazy loading](https://kamdev-choudhary.github.io/tablergrid/docs/lazy-loading).

## Entry points

| Import | Contents |
| --- | --- |
| `tablergrid` | `DataGrid`, `defineColumns`, `actionsColumn`, `listSource`, `encodeGridRequest`, `GridSelect` and the types |
| `tablergrid/contract` | The request contract for your API: types and helpers. No dependencies, no React. |
| `tablergrid/zod` | zod schemas that parse and check a request on your API |
| `tablergrid/react-query` | Optional `useGridQuery` hook for TanStack Query users |
| `tablergrid/drizzle` | Applies a grid request to a Drizzle ORM query (PostgreSQL, MySQL, SQLite) |
| `tablergrid/icons` | The grid's icons, each a separate export |
| `tablergrid/tailwind.css` | For Tailwind CSS v4 apps |
| `tablergrid/styles.css` | Precompiled, for apps without Tailwind |
| `tablergrid/theme.css` | Default color tokens |

The package is ESM only, ships one file per module and has no side effects outside its CSS, so bundlers keep only what you import. `DataGrid` is about 32 kB minified and brotlied, not counting its dependencies. The Excel writer loads the first time someone exports.

## Documentation

- **Getting started**: [Introduction](https://kamdev-choudhary.github.io/tablergrid/docs/introduction), [Installation](https://kamdev-choudhary.github.io/tablergrid/docs/installation), [Client data](https://kamdev-choudhary.github.io/tablergrid/docs/client-data)
- **Features**: [Sorting, filtering and search](https://kamdev-choudhary.github.io/tablergrid/docs/sorting-filtering-search), [Selection](https://kamdev-choudhary.github.io/tablergrid/docs/selection), [Grouping and totals](https://kamdev-choudhary.github.io/tablergrid/docs/grouping-and-totals), [Editing](https://kamdev-choudhary.github.io/tablergrid/docs/editing), [Export](https://kamdev-choudhary.github.io/tablergrid/docs/export), [Row actions and icons](https://kamdev-choudhary.github.io/tablergrid/docs/row-actions-and-icons), [Keyboard](https://kamdev-choudhary.github.io/tablergrid/docs/keyboard)
- **State**: [Saved views and URL](https://kamdev-choudhary.github.io/tablergrid/docs/saved-views-and-url), [Controlled state](https://kamdev-choudhary.github.io/tablergrid/docs/controlled-state)
- **Customizing**: [Styling](https://kamdev-choudhary.github.io/tablergrid/docs/styling), [Translations](https://kamdev-choudhary.github.io/tablergrid/docs/translations), [Icons](https://kamdev-choudhary.github.io/tablergrid/docs/icons)
- **Reference**: [DataGrid props](https://kamdev-choudhary.github.io/tablergrid/docs/datagrid-props), [Request contract](https://kamdev-choudhary.github.io/tablergrid/docs/contract)

## Contributing

Issues and pull requests are welcome at [github.com/kamdev-choudhary/tablergrid](https://github.com/kamdev-choudhary/tablergrid/issues).

```sh
pnpm install
pnpm build          # the library, into dist/
pnpm dev            # rebuild the library on change
pnpm site:dev       # the docs site (Astro), after one pnpm build
pnpm typecheck
pnpm test           # unit, component and PostgreSQL (PGlite) tests
pnpm bench          # performance benchmarks, see bench/README.md
pnpm check:package  # publint and attw
pnpm size           # bundle size limits
```

The repository is a pnpm workspace: the library at the root and the documentation site in `site/`. Docs pages are MDX files in `site/src/content/docs/`.

For any user-facing change, add a changeset with `pnpm changeset`. After CI passes on `main`, the release workflow collects changesets into a "Version packages" pull request; merging it publishes to npm with provenance. Publishing needs either npm trusted publishing set up for this repository or an `NPM_TOKEN` secret.

## License

MIT. Icons from [Tabler Icons](https://tabler.io/icons), MIT.
