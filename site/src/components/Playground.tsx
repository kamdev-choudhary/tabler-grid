import { useId, useMemo, useState, type ReactNode } from "react";
import {
  DataGrid,
  type GridDensity,
  type GridLocaleTextOverrides,
  type GridPaginationMode,
  type GridServerSource,
} from "tablergrid";
import { shipmentColumns } from "./demos/columns.tsx";
import { makeShipments, type Shipment } from "./demos/data.ts";
import { fakeShipmentsApi } from "./demos/fake-api.ts";

/** The German words from the Translations guide, plus a few more. */
const GERMAN: GridLocaleTextOverrides = {
  yes: "Ja",
  no: "Nein",
  search: "Suchen",
  searchRows: "Zeilen durchsuchen",
  searchPlaceholder: "Suchen…",
  clearSearch: "Suche löschen",
  loading: "Wird geladen",
  refresh: "Aktualisieren",
  filters: "Filter",
  filtersActive: (count) => `Filter (${count} aktiv)`,
  addFilter: "Filter hinzufügen",
  clearAllFilters: "Alle Filter entfernen",
  columns: "Spalten",
  density: "Zeilenhöhe",
  densityCompact: "Kompakt",
  densityStandard: "Standard",
  densityComfortable: "Großzügig",
  export: "Exportieren",
  emptyTitle: "Noch keine Einträge",
  noMatchTitle: "Keine passenden Zeilen",
  errorTitle: "Die Zeilen konnten nicht geladen werden",
  tryAgain: "Erneut versuchen",
  rowsPerPage: "Zeilen pro Seite",
  rowCount: (count) => `${count} Zeilen`,
  paginationRange: (from, to, total) => `${from}–${to} von ${total}`,
  pageOf: (page, pageCount) => `Seite ${page} von ${pageCount}`,
  selectionCount: (count, allMatching) => (allMatching ? `Alle ${count} ausgewählt` : `${count} ausgewählt`),
  clearSelection: "Auswahl aufheben",
  sortAscending: "Aufsteigend sortieren",
  sortDescending: "Absteigend sortieren",
  hideColumn: "Spalte ausblenden",
  operators: { contains: "enthält", equals: "ist gleich", isEmpty: "ist leer", is: "ist", isNot: "ist nicht" },
  aggregations: { sum: "Summe", avg: "Durchschnitt" },
};

const FLAGS = [
  ["enableSearch", "Search box"],
  ["enableFilters", "Filters"],
  ["enableColumnMenu", "Column menus"],
  ["enableColumnReorder", "Drag to reorder columns"],
  ["enableGrouping", "Grouping"],
  ["enableExport", "Export"],
  ["enableDensity", "Density menu"],
] as const;
type Flag = (typeof FLAGS)[number][0];

type Options = {
  data: "rows" | "dataSource";
  latency: number;
  fail: boolean;
  paginationMode: GridPaginationMode;
  density: GridDensity;
  checkboxSelection: boolean;
  german: boolean;
  height: number;
  flags: Record<Flag, boolean>;
};

const DEFAULTS: Options = {
  data: "rows",
  latency: 400,
  fail: false,
  paginationMode: "pages",
  density: "standard",
  checkboxSelection: true,
  german: false,
  height: 480,
  flags: Object.fromEntries(FLAGS.map(([flag]) => [flag, true])) as Record<Flag, boolean>,
};

function snippet(o: Options): string {
  const server = o.data === "dataSource";
  const imports = ["DataGrid", "defineColumns"];
  if (server) imports.push("encodeGridRequest", "type GridServerSource");
  if (o.german) imports.push("type GridLocaleTextOverrides");

  const props: string[] = ['  aria-label="Shipments"'];
  props.push(server ? "  dataSource={source}" : "  rows={shipments}");
  props.push("  columns={columns}", "  getRowId={(s) => s.id}");
  if (o.checkboxSelection) props.push("  checkboxSelection");
  if (o.paginationMode !== "pages") props.push(`  paginationMode="${o.paginationMode}"`);
  if (o.density !== "standard") props.push(`  initialState={{ density: "${o.density}" }}`);
  for (const [flag] of FLAGS) if (!o.flags[flag]) props.push(`  ${flag}={false}`);
  if (o.german) props.push("  localeText={GERMAN}");
  props.push(`  height={${o.height}}`);

  const lines = [
    imports.length > 2
      ? `import {\n${imports.map((i) => `  ${i},`).join("\n")}\n} from "tablergrid";`
      : `import { ${imports.join(", ")} } from "tablergrid";`,
    'import { STATUS_OPTIONS, type Shipment } from "./shipments"; // your row type and options',
    "",
    "const columns = defineColumns<Shipment>([",
    '  { field: "id", headerName: "Shipment", pinned: "start" },',
    '  { field: "customer", headerName: "Customer" },',
    '  { field: "status", headerName: "Status", type: "select", options: STATUS_OPTIONS },',
    '  { field: "shippedOn", headerName: "Shipped", type: "date" },',
    server
      ? '  { field: "freight", headerName: "Freight", type: "number" },'
      : '  { field: "freight", headerName: "Freight", type: "number", aggregation: "sum" },',
    "]);",
  ];
  if (server)
    lines.push(
      "",
      "const source: GridServerSource<Shipment> = {",
      "  fetchRows: async (request, signal) => {",
      "    const params = new URLSearchParams(encodeGridRequest(request));",
      "    const res = await fetch(`/api/shipments?${params}`, { signal });",
      '    if (!res.ok) throw new Error("Couldn\'t load shipments.");',
      "    return res.json(); // { rows, rowCount }",
      "  },",
      "};",
    );
  if (o.german)
    lines.push(
      "",
      "// Any key left out stays in English. Every key is listed in the Translations guide.",
      "const GERMAN: GridLocaleTextOverrides = {",
      '  search: "Suchen",',
      '  filters: "Filter",',
      '  columns: "Spalten",',
      '  export: "Exportieren",',
      '  rowsPerPage: "Zeilen pro Seite",',
      "  paginationRange: (from, to, total) => `${from}–${to} von ${total}`,",
      "};",
    );
  lines.push("", "export function Shipments() {", "  return (", "    <DataGrid");
  lines.push(...props.map((p) => `    ${p}`), "    />", "  );", "}");
  return lines.join("\n");
}

export default function Playground() {
  const [o, setO] = useState<Options>(DEFAULTS);
  const set = <K extends keyof Options>(key: K, value: Options[K]) => setO((prev) => ({ ...prev, [key]: value }));

  const rows = useMemo(() => makeShipments(), []);
  const columns = useMemo(
    () =>
      o.data === "dataSource"
        ? shipmentColumns().map((c) => ({ ...c, aggregation: undefined }))
        : shipmentColumns(),
    [o.data],
  );
  const source = useMemo<GridServerSource<Shipment>>(() => {
    const types = new Map(columns.map((c) => [c.field, c.type ?? "text"]));
    return {
      fetchRows: (request, signal) => fakeShipmentsApi(request, signal, { types, latency: o.latency, fail: o.fail }),
      // A new key drops cached pages, so a changed delay or error shows at once.
      key: `${o.latency}:${o.fail}`,
    };
  }, [columns, o.latency, o.fail]);

  const code = snippet(o);
  const server = o.data === "dataSource";
  // initialState and the data mode are read when the grid mounts, so those start a new grid.
  const gridKey = `${o.data}:${o.paginationMode}:${o.density}`;

  return (
    <div className="grid gap-8 lg:grid-cols-[17rem_minmax(0,1fr)]">
      <form className="space-y-6 text-sm" onSubmit={(e) => e.preventDefault()} aria-label="Grid options">
        <Group legend="Data">
          <Radio name="data" value="rows" current={o.data} onChange={(v) => set("data", v)}>
            <code className="font-mono text-[0.8rem]">rows</code>: all 10,000 in the browser
          </Radio>
          <Radio name="data" value="dataSource" current={o.data} onChange={(v) => set("data", v)}>
            <code className="font-mono text-[0.8rem]">dataSource</code>: a pretend server, one page at a time
          </Radio>
          <fieldset disabled={!server} className="mt-3 space-y-3 border-s-2 border-rule ps-3 disabled:opacity-60">
            <legend className="sr-only">Pretend server</legend>
            <Range
              label="Server delay"
              value={o.latency}
              min={0}
              max={2000}
              step={50}
              format={(v) => `${v} ms`}
              onChange={(v) => set("latency", v)}
            />
            <Check checked={o.fail} onChange={(v) => set("fail", v)}>
              Answer with an error
            </Check>
          </fieldset>
        </Group>

        <Group legend="Pagination">
          <Radio name="pagination" value="pages" current={o.paginationMode} onChange={(v) => set("paginationMode", v)}>
            Pages
          </Radio>
          <Radio
            name="pagination"
            value="infinite"
            current={o.paginationMode}
            onChange={(v) => set("paginationMode", v)}
          >
            Infinite scroll
          </Radio>
        </Group>

        <Group legend="Starting density">
          {(["compact", "standard", "comfortable"] as const).map((d) => (
            <Radio key={d} name="density" value={d} current={o.density} onChange={(v) => set("density", v)}>
              {d[0]!.toUpperCase() + d.slice(1)}
            </Radio>
          ))}
        </Group>

        <Group legend="Features">
          <Check checked={o.checkboxSelection} onChange={(v) => set("checkboxSelection", v)}>
            Checkbox selection
          </Check>
          {FLAGS.map(([flag, label]) => (
            <Check
              key={flag}
              checked={o.flags[flag]}
              onChange={(v) => set("flags", { ...o.flags, [flag]: v })}
            >
              {label}
            </Check>
          ))}
        </Group>

        <Group legend="Look">
          <Check checked={o.german} onChange={(v) => set("german", v)}>
            German words (<code className="font-mono text-[0.8rem]">localeText</code>)
          </Check>
          <Range
            label="Height"
            value={o.height}
            min={320}
            max={720}
            step={20}
            format={(v) => `${v}px`}
            onChange={(v) => set("height", v)}
          />
        </Group>

        <button
          type="button"
          className="rounded-md border border-rule px-3 py-1.5 font-medium hover:border-cobalt"
          onClick={() => setO(DEFAULTS)}
        >
          Reset options
        </button>
      </form>

      <div className="min-w-0 space-y-8">
        <div style={{ minHeight: o.height + 110 }}>
          {server ? (
            <DataGrid
              key={gridKey}
              aria-label="Shipments"
              dataSource={source}
              columns={columns}
              getRowId={(r) => r.id}
              checkboxSelection={o.checkboxSelection}
              paginationMode={o.paginationMode}
              initialState={{ density: o.density }}
              localeText={o.german ? GERMAN : undefined}
              height={o.height}
              {...o.flags}
            />
          ) : (
            <DataGrid
              key={gridKey}
              aria-label="Shipments"
              rows={rows}
              columns={columns}
              getRowId={(r) => r.id}
              checkboxSelection={o.checkboxSelection}
              paginationMode={o.paginationMode}
              initialState={{ density: o.density }}
              localeText={o.german ? GERMAN : undefined}
              height={o.height}
              exportFileName="shipments"
              {...o.flags}
            />
          )}
        </div>
        <CodeSnippet code={code} />
      </div>
    </div>
  );
}

function Group({ legend, children }: { legend: string; children: ReactNode }) {
  return (
    <fieldset className="space-y-2">
      <legend className="mb-2 font-semibold">{legend}</legend>
      {children}
    </fieldset>
  );
}

function Radio<T extends string>({
  name,
  value,
  current,
  onChange,
  children,
}: {
  name: string;
  value: T;
  current: T;
  onChange: (value: T) => void;
  children: ReactNode;
}) {
  return (
    <label className="flex cursor-pointer items-start gap-2.5">
      <input
        type="radio"
        name={name}
        value={value}
        checked={current === value}
        onChange={() => onChange(value)}
        className="mt-1 size-4 shrink-0 accent-cobalt"
      />
      <span>{children}</span>
    </label>
  );
}

function Check({
  checked,
  onChange,
  children,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  children: ReactNode;
}) {
  return (
    <label className="flex cursor-pointer items-start gap-2.5">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-1 size-4 shrink-0 accent-cobalt"
      />
      <span>{children}</span>
    </label>
  );
}

function Range({
  label,
  value,
  min,
  max,
  step,
  format,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  format: (value: number) => string;
  onChange: (value: number) => void;
}) {
  const id = useId();
  return (
    <div>
      <div className="flex justify-between">
        <label htmlFor={id}>{label}</label>
        <output htmlFor={id} className="tabular-nums text-muted-foreground">
          {format(value)}
        </output>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-valuetext={format(value)}
        onChange={(e) => onChange(Number(e.target.value))}
        className="mt-1 w-full accent-cobalt"
      />
    </div>
  );
}

function CodeSnippet({ code }: { code: string }) {
  const [copied, setCopied] = useState<"idle" | "copied" | "failed">("idle");
  return (
    <figure className="code-block">
      <figcaption className="code-head">
        <span className="code-title">Shipments.tsx</span>
        <button
          type="button"
          className="code-copy"
          aria-label="Copy Shipments.tsx"
          data-copied={copied === "copied" ? "" : undefined}
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(code);
              setCopied("copied");
            } catch {
              setCopied("failed");
            }
            setTimeout(() => setCopied("idle"), 1600);
          }}
        >
          {copied === "copied" ? "Copied" : copied === "failed" ? "Couldn't copy" : "Copy"}
        </button>
        <span className="sr-only" aria-live="polite">
          {copied === "copied" ? "Copied to the clipboard" : ""}
        </span>
      </figcaption>
      <pre className="astro-code" tabIndex={0}>
        <code>{code}</code>
      </pre>
    </figure>
  );
}
