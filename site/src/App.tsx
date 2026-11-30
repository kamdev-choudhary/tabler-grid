import { useMemo, useState, type ReactNode } from "react";
import { actionsColumn, DataGrid, defineColumns } from "tablergrid";
import { IconTrash2 } from "tablergrid/icons";
import { makeShipments, STATUS_OPTIONS, type Shipment } from "./data.ts";

const REPO = "https://github.com/kamdev-choudhary/tablergrid";
const NPM = "https://www.npmjs.com/package/tablergrid";

const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

const STATUS_TONE: Record<Shipment["status"], string> = {
  booked: "bg-muted text-muted-foreground",
  in_transit: "bg-cobalt/12 text-cobalt",
  delayed: "bg-amber/25 text-ink",
  delivered: "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300",
  cancelled: "bg-rose-500/12 text-rose-700 dark:text-rose-300",
};

export function App() {
  const [rows, setRows] = useState(() => makeShipments());

  const columns = useMemo(
    () =>
      defineColumns<Shipment>([
        actionsColumn<Shipment>({
          label: (row) => row.id,
          items: (row) => [
            {
              label: "Delete shipment",
              icon: IconTrash2,
              destructive: true,
              onSelect: () => setRows((all) => all.filter((r) => r.id !== row.id)),
            },
          ],
        }),
        { field: "id", headerName: "Shipment", width: 120, pinned: "start" },
        { field: "customer", headerName: "Customer", width: 190, editable: true },
        {
          field: "status",
          headerName: "Status",
          type: "select",
          options: STATUS_OPTIONS,
          width: 130,
          editable: true,
          renderCell: ({ row, formatted }) => (
            <span
              className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_TONE[row.status]}`}
            >
              {formatted}
            </span>
          ),
        },
        { field: "origin", headerName: "From", width: 130 },
        { field: "destination", headerName: "To", width: 130 },
        { field: "carrier", headerName: "Carrier", width: 130 },
        { field: "shippedOn", headerName: "Shipped", type: "date", width: 130 },
        {
          field: "weightKg",
          headerName: "Weight (kg)",
          type: "number",
          width: 130,
          aggregation: "sum",
          editable: true,
          validate: (value) =>
            typeof value === "number" && value > 0 ? null : "Enter a weight above 0",
        },
        {
          field: "freight",
          headerName: "Freight",
          type: "number",
          width: 140,
          aggregation: "sum",
          valueFormatter: (value) => money.format(Number(value)),
          aggregationFormatter: (value) => money.format(value),
        },
        { field: "insured", headerName: "Insured", type: "boolean", width: 110 },
      ]),
    [],
  );

  return (
    <>
      <Header />
      <main>
        <Hero />
        <section aria-labelledby="demo" className="mx-auto max-w-7xl px-4 sm:px-6">
          <h2 id="demo" className="sr-only">
            Live demo
          </h2>
          <p className="mb-3 max-w-3xl text-sm text-muted-foreground">
            A real grid with {rows.length.toLocaleString("en-US")} shipments, running in this page.
            Shift-click headers to sort by several columns, group by carrier from a column menu,
            double-click a weight to edit it, or export what you see.
          </p>
          <DataGrid
            aria-label="Shipments"
            rows={rows}
            columns={columns}
            getRowId={(row) => row.id}
            checkboxSelection
            stateKey="demo"
            height={600}
            exportFileName="shipments"
            searchPlaceholder="Search customers, cities, carriers…"
            onCellEdit={({ row, field, value }) =>
              setRows((all) => all.map((r) => (r.id === row.id ? { ...r, [field]: value } : r)))
            }
            bulkActions={(selection) => (
              <button
                type="button"
                className="h-8 rounded-md px-3 text-sm font-medium text-destructive hover:bg-destructive/10"
                onClick={() => {
                  const ids = new Set(selection.ids);
                  setRows((all) => all.filter((r) => !ids.has(r.id)));
                  selection.clear();
                }}
              >
                Delete selected
              </button>
            )}
            renderDetailPanel={(row) => (
              <dl className="grid grid-cols-2 gap-x-8 gap-y-1 px-4 py-3 text-sm sm:grid-cols-4">
                <Detail term="Route">
                  {row.origin} to {row.destination}
                </Detail>
                <Detail term="Carrier">{row.carrier}</Detail>
                <Detail term="Rate">{money.format(row.freight / row.weightKg)} per kg</Detail>
                <Detail term="Cover">{row.insured ? "Insured" : "Not insured"}</Detail>
              </dl>
            )}
          />
        </section>
        <Features />
        <QuickStart />
        <ServerSide />
        <Theming />
      </main>
      <Footer />
    </>
  );
}

function Detail({ term, children }: { term: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-muted-foreground">{term}</dt>
      <dd className="font-medium">{children}</dd>
    </div>
  );
}

function Header() {
  const [dark, setDark] = useState(() => document.documentElement.classList.contains("dark"));
  const toggle = () => {
    const next = !dark;
    document.documentElement.classList.toggle("dark", next);
    try {
      localStorage.setItem("theme", next ? "dark" : "light");
    } catch {}
    setDark(next);
  };
  return (
    <header className="mx-auto flex max-w-7xl items-center gap-6 px-4 py-5 sm:px-6">
      <a href="#" className="flex items-center gap-2.5 font-display text-lg font-bold tracking-tight">
        <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" className="size-7" />
        tablergrid
      </a>
      <nav className="ms-auto flex items-center gap-1 text-sm">
        <a className="rounded-md px-3 py-2 hover:bg-accent" href="#start">
          Docs
        </a>
        <a className="rounded-md px-3 py-2 hover:bg-accent" href={REPO}>
          GitHub
        </a>
        <a className="rounded-md px-3 py-2 hover:bg-accent" href={NPM}>
          npm
        </a>
        <button
          type="button"
          onClick={toggle}
          className="rounded-md px-3 py-2 hover:bg-accent"
          aria-pressed={dark}
        >
          {dark ? "Light" : "Dark"}
        </button>
      </nav>
    </header>
  );
}

function Hero() {
  return (
    <section className="relative">
      <div aria-hidden="true" className="sheet absolute inset-0 -z-10 opacity-70" />
      <div className="mx-auto max-w-7xl px-4 pt-14 pb-12 sm:px-6 sm:pt-20">
        <h1 className="max-w-4xl font-display text-[clamp(2.75rem,7vw,5.5rem)] leading-[0.95] font-extrabold tracking-[-0.035em] text-balance">
          Every list in your app, one grid.
        </h1>
        <p className="mt-6 max-w-2xl text-lg leading-relaxed text-muted-foreground">
          A React data grid with sorting, filters, grouping, inline editing, pinned columns, CSV
          and Excel export, saved views and server-side data. Built on TanStack Table and Base UI,
          styled with Tailwind CSS, and only the parts you import end up in your bundle.
        </p>
        <div className="mt-8 flex flex-wrap items-center gap-3">
          <CopyCommand command="pnpm add tablergrid" />
          <a
            href="#start"
            className="inline-flex h-11 items-center rounded-lg bg-ink px-5 text-sm font-semibold text-paper hover:opacity-90"
          >
            Get started
          </a>
        </div>
      </div>
    </section>
  );
}

function CopyCommand({ command }: { command: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={() => {
        void navigator.clipboard?.writeText(command).then(() => {
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        });
      }}
      className="inline-flex h-11 items-center gap-3 rounded-lg border border-input bg-card px-4 font-mono text-sm hover:border-cobalt"
      aria-label={`Copy "${command}"`}
    >
      <span className="text-muted-foreground select-none">$</span>
      {command}
      <span className="w-12 text-end font-sans text-xs text-muted-foreground">
        {copied ? "Copied" : "Copy"}
      </span>
    </button>
  );
}

const FEATURES: [string, string][] = [
  ["Data", "All rows in memory, server pages, or infinite scroll, client or server."],
  ["Sorting", "Click a header; Shift-click to sort by more columns. Empty values go last."],
  ["Filtering", "Operators per type (text, number, date, select, boolean), joined with AND or OR."],
  ["Search", "One box across every searchable column."],
  ["Columns", "Show, hide, drag to reorder, resize, and pin to either edge."],
  ["Rows", "Checkbox selection with Shift ranges, bulk actions and a detail panel per row."],
  ["Grouping", "Group by one or more columns with totals per group."],
  ["Totals", "Sum, average, min, max and count in group rows and a summary row."],
  ["Editing", "Double-click or Enter to edit, with validation and async saves that revert on error."],
  ["Export", "CSV and Excel with typed cells: what's shown, the selection, or every matching row."],
  ["State", "Density, saved views, and the whole grid state in the URL."],
  ["Keyboard", "Arrows, Home and End, Page Up and Down, Enter or F2 to edit, Space to select."],
];

function Features() {
  return (
    <section aria-labelledby="features" className="mx-auto max-w-7xl px-4 py-24 sm:px-6">
      <h2 id="features" className="font-display text-4xl font-bold tracking-tight">
        What's in the box
      </h2>
      <dl className="mt-10 grid gap-x-12 border-t border-rule sm:grid-cols-2">
        {FEATURES.map(([term, text]) => (
          <div key={term} className="grid grid-cols-[7rem_1fr] gap-4 border-b border-rule py-4">
            <dt className="font-semibold">{term}</dt>
            <dd className="text-muted-foreground">{text}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function Code({ children, label }: { children: string; label?: string }) {
  return (
    <figure className="min-w-0">
      {label && <figcaption className="mb-2 text-sm text-muted-foreground">{label}</figcaption>}
      <pre className="overflow-x-auto rounded-lg bg-code p-4 font-mono text-[0.8125rem] leading-relaxed">
        <code>{children}</code>
      </pre>
    </figure>
  );
}

function QuickStart() {
  const steps: { title: string; body: ReactNode; code: string; label?: string }[] = [
    {
      title: "Install",
      body: "React 19 and TanStack Query are peer dependencies.",
      code: "pnpm add tablergrid @tanstack/react-query",
    },
    {
      title: "Add the styles",
      body: (
        <>
          With Tailwind CSS v4, import the grid's source into your stylesheet so your build
          generates its classes. Without Tailwind, import <code className="font-mono">tablergrid/styles.css</code>{" "}
          once instead.
        </>
      ),
      label: "app.css",
      code: `@import "tailwindcss";
@import "tablergrid/tailwind.css";
@import "tablergrid/theme.css"; /* skip if you already use shadcn tokens */`,
    },
    {
      title: "Render a grid",
      body: "Columns are typed against your row, and every option has a sensible default.",
      label: "shipments.tsx",
      code: `import { DataGrid, defineColumns } from "tablergrid";

const columns = defineColumns<Shipment>([
  { field: "id", headerName: "Shipment", pinned: "start" },
  { field: "status", type: "select", options: STATUS_OPTIONS },
  { field: "shippedOn", type: "date" },
  { field: "freight", type: "number", aggregation: "sum" },
]);

export function Shipments({ rows }: { rows: Shipment[] }) {
  return <DataGrid rows={rows} columns={columns} getRowId={(s) => s.id} />;
}`,
    },
  ];
  return (
    <section id="start" aria-labelledby="start-title" className="border-t border-rule">
      <div className="mx-auto max-w-7xl px-4 py-24 sm:px-6">
        <h2 id="start-title" className="font-display text-4xl font-bold tracking-tight">
          Quick start
        </h2>
        <ol className="mt-10 space-y-12">
          {steps.map((step, i) => (
            <li key={step.title} className="grid gap-6 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
              <div className="flex gap-4">
                <span
                  aria-hidden="true"
                  className="flex size-8 shrink-0 items-center justify-center rounded-full bg-amber font-display font-bold text-[#14213d]"
                >
                  {i + 1}
                </span>
                <div>
                  <h3 className="font-display text-xl font-semibold">{step.title}</h3>
                  <p className="mt-1 text-muted-foreground">{step.body}</p>
                </div>
              </div>
              <Code label={step.label}>{step.code}</Code>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

function ServerSide() {
  return (
    <section aria-labelledby="server" className="border-t border-rule">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-24 sm:px-6 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
        <div>
          <h2 id="server" className="font-display text-4xl font-bold tracking-tight">
            Big tables stay on the server
          </h2>
          <p className="mt-4 text-muted-foreground">
            Give the grid a <code className="font-mono">dataSource</code> instead of rows. It asks
            for one page at a time with the sort, filters and search on screen, through TanStack
            Query. The same request schema, from <code className="font-mono">tablergrid/contract</code>,
            validates it on your API, and that import has no React in it.
          </p>
        </div>
        <div className="grid min-w-0 gap-6">
          <Code label="Client">{`<DataGrid
  columns={columns}
  getRowId={(s) => s.id}
  stateKey="shipments"
  syncUrl
  dataSource={{
    queryKey: ["shipments"],
    fetchRows: async (request, signal) => {
      const params = new URLSearchParams(encodeGridRequest(request));
      const res = await fetch(\`/api/shipments?\${params}\`, { signal });
      return res.json(); // { rows, rowCount }
    },
  }}
/>`}</Code>
          <Code label="Server">{`import { gridRequestSchema } from "tablergrid/contract";

const request = gridRequestSchema.parse(query);
// request.page, request.pageSize, request.sort,
// request.filters, request.search`}</Code>
        </div>
      </div>
    </section>
  );
}

function Theming() {
  return (
    <section aria-labelledby="theming" className="border-t border-rule">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-24 sm:px-6 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
        <div>
          <h2 id="theming" className="font-display text-4xl font-bold tracking-tight">
            Your colors, not ours
          </h2>
          <p className="mt-4 text-muted-foreground">
            The grid reads the shadcn color tokens, so an app that already has them is themed with
            no extra work. This page sets cobalt as primary and a highlighter amber as secondary,
            which is why selected rows look the way they do. Add a <code className="font-mono">.dark</code>{" "}
            class for dark mode.
          </p>
        </div>
        <Code label="app.css">{`:root {
  --primary: #2f5bea;
  --secondary: #fdf0cf;   /* selected rows and chips */
  --border: #dce3f0;
  --tablergrid-shadow-pop: 0 8px 24px rgb(20 33 61 / 0.12);
}`}</Code>
      </div>
    </section>
  );
}

function Footer() {
  return (
    <footer className="border-t border-rule">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-10 text-sm text-muted-foreground sm:px-6">
        <span>MIT licensed.</span>
        <a className="hover:text-foreground" href={REPO}>
          Source on GitHub
        </a>
        <a className="hover:text-foreground" href={NPM}>
          tablergrid on npm
        </a>
        <a className="hover:text-foreground" href="https://tabler.io/icons">
          Icons from Tabler
        </a>
      </div>
    </footer>
  );
}
