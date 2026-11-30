# tablergrid

A data grid for React. Give it rows and columns, and people get sorting, filtering, search, column controls, selection, grouping, totals, inline editing, CSV and Excel export, saved views and server-side data, with a spreadsheet-like keyboard.

Built on [TanStack Table v9](https://tanstack.com/table), [TanStack Virtual](https://tanstack.com/virtual) and [Base UI](https://base-ui.com), styled with Tailwind CSS using the shadcn/ui color tokens.

**[Documentation and live demos](https://kamdev-choudhary.github.io/tablergrid/)**

## Install

```sh
pnpm add tablergrid
```

Peer dependencies: `react` and `react-dom` 19 or later. Optional: `zod` 4 (server schemas), `drizzle-orm` (the Drizzle adapter) and `@tanstack/react-query` 5 (the `useGridQuery` helper). The grid needs no data library or provider.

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

## Use

```tsx
import { DataGrid, defineColumns } from "tablergrid";

const columns = defineColumns<Shipment>([
  { field: "id", headerName: "Shipment", pinned: "start" },
  { field: "status", type: "select", options: STATUS_OPTIONS },
  { field: "shippedOn", type: "date" },
  { field: "freight", type: "number", aggregation: "sum" },
]);

<DataGrid rows={shipments} columns={columns} getRowId={(s) => s.id} />;
```

For server-side data, pass a `dataSource` (the grid loads, caches and cancels pages itself), or pass `rows` with `rowCount` and load pages with any library through `onRequestChange`. Parse the request on your API with `gridRequestSchema` from `tablergrid/zod`. With Drizzle ORM, `gridQuery` from `tablergrid/drizzle` applies sort, filters, search and paging for you, with the same results as a client-side grid. See [Server-side data](https://kamdev-choudhary.github.io/tablergrid/docs/server-data).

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

The package is ESM only, ships one file per module and has no side effects outside its CSS, so bundlers keep only what you import. The Excel writer loads the first time someone exports.

## Develop

```sh
pnpm install
pnpm build        # the library, into dist/
pnpm dev          # rebuild the library on change
pnpm site:dev     # the docs site (Astro), after one pnpm build
pnpm site:build   # library and site
pnpm typecheck
pnpm test         # unit, component and PostgreSQL (PGlite) tests
pnpm check:package  # publint and attw
pnpm size         # bundle size limits
```

The repository is a pnpm workspace: the library at the root and the documentation site in `site/`. Docs pages are MDX files in `site/src/content/docs/`.

## Releasing

Describe each user-facing change with `pnpm changeset`. On `main`, the release workflow collects changesets into a "Version packages" pull request; merging it publishes to npm with provenance. It needs either npm trusted publishing set up for this repository, or an `NPM_TOKEN` secret.

## License

MIT. Icons from [Tabler Icons](https://tabler.io/icons), MIT.
