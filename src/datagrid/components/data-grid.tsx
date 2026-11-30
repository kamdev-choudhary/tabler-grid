import { cn } from "../../cn.ts";
import {
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { GridContext, GridUiContext, type GridUi } from "../core/context.ts";
import { useDataGrid } from "../core/use-data-grid.ts";
import { useFillHeight } from "../core/use-fill-height.ts";
import type { DataGridProps } from "../types/grid.ts";
import { GridBody } from "./body/grid-body.tsx";
import { createGridNavStore, GridNavContext } from "./body/grid-nav.ts";
import { ErrorBanner, GridAnnouncer } from "./overlays/grid-status.tsx";
import { newFilterItem } from "./filters/filter-panel.tsx";
import { GridFooter } from "./footer/grid-footer.tsx";
import { SelectionBar } from "./footer/selection-bar.tsx";
import { SummaryRow, summaryColumns } from "./footer/summary-row.tsx";
import { HeaderRow } from "./header/header-row.tsx";
import { ActiveChips } from "./toolbar/active-chips.tsx";
import { GridToolbar } from "./toolbar/grid-toolbar.tsx";

// Opaque row tones, so pinned cells match the row behind them.
const ROW_TONES = {
  "--grid-row-hover": "color-mix(in oklab, var(--card), var(--foreground) 4%)",
  "--grid-row-selected": "color-mix(in oklab, var(--card), var(--secondary) 55%)",
  "--grid-row-selected-hover":
    "color-mix(in oklab, var(--card), var(--secondary) 75%)",
} as CSSProperties;

/**
 * A data grid: sorting, filters (AND/OR), search, client or server pagination, infinite
 * scroll, selection, column show/hide, resize, reorder and pinning, grouping with totals,
 * inline editing, detail panels, CSV/Excel export, saved views and URL state.
 *
 * Client-side (all rows in memory):
 *   <DataGrid rows={drivers} columns={columns} getRowId={(d) => d.id} />
 *
 * Server-side (your API applies page/sort/filters/search; see `tablergrid/contract`):
 *   <DataGrid dataSource={{ fetchRows }} columns={columns} getRowId={(b) => b.id} />
 *
 * Server-side with your own data loading (TanStack Query, SWR, …):
 *   <DataGrid rows={page.rows} rowCount={page.rowCount} loading={isFetching} onRequestChange={setRequest} … />
 *
 * See the README for every option.
 */
export function DataGrid<TRow>(props: DataGridProps<TRow>) {
  const grid = useDataGrid(props);
  const { table, byField, grid: state } = grid;

  // The visible width of the scrolling area, for panels that shouldn't scroll sideways.
  const scrollRef = useRef<HTMLDivElement>(null);
  const sectionRef = useRef<HTMLElement>(null);
  const fill = props.height === "fill";
  const fillHeight = useFillHeight(fill, sectionRef, scrollRef);
  const [viewportWidth, setViewportWidth] = useState(0);
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const observer = new ResizeObserver(() => setViewportWidth(el.clientWidth));
    observer.observe(el);
    setViewportWidth(el.clientWidth);
    return () => observer.disconnect();
  }, []);

  const [filtersOpen, setFiltersOpen] = useState(false);
  const ui = useMemo<GridUi>(
    () => ({
      openFilters: (field) => {
        const column = field ? byField.get(field) : undefined;
        if (column)
          state.set("filters", (f) => ({
            ...f,
            items: [...f.items, newFilterItem(column)],
          }));
        // Wait for the column menu to close and hand focus back, or the panel closes again.
        setTimeout(() => setFiltersOpen(true), 0);
      },
    }),
    [byField, state],
  );

  const rowCount = grid.serverSide ? grid.data.rowCount : table.getRowCount();
  const hasSummary = summaryColumns(grid) !== null;
  // Header + rows (all pages) + summary; -1 ("unknown") when the server stopped counting.
  const ariaRowCount = grid.data.rowCountCapped
    ? -1
    : rowCount + 1 + (hasSummary ? 1 : 0);

  // The keyboard position, shared by the header and body (see body/grid-nav.ts).
  const [nav] = useState(createGridNavStore);

  return (
    <GridContext.Provider value={grid}>
      <GridUiContext.Provider value={ui}>
      <GridNavContext.Provider value={nav}>
        <section
          ref={sectionRef}
          data-tablergrid=""
          className={cn(
            "flex min-w-0 flex-col overflow-hidden rounded-xl border bg-card text-sm",
            props.className,
          )}
          style={ROW_TONES}
        >
          <GridToolbar
            filtersOpen={filtersOpen}
            onFiltersOpenChange={setFiltersOpen}
          />
          <ActiveChips onEditFilters={() => setFiltersOpen(true)} />
          <SelectionBar />
          <ErrorBanner />
          <div
            ref={scrollRef}
            // x only: vertical scroll must hand off to the page once the grid hits its top/bottom.
            className="relative overflow-auto overscroll-x-contain"
            style={{
              height: fill ? (fillHeight ?? 560) : (props.height ?? 560),
              // Focus scrolling keeps cells clear of the sticky header and summary rows.
              scrollPaddingTop: 40,
              scrollPaddingBottom: hasSummary ? 40 : undefined,
            }}
          >
            {/* Keys and focus of every cell, header included, go through GridBody's handler. */}
            {/* oxlint-disable-next-line jsx-a11y/no-static-element-interactions */}
            <div
              role="grid"
              // Named here only: the section around it would announce the same name twice.
              aria-label={props["aria-label"]}
              aria-rowcount={ariaRowCount}
              aria-colcount={table.getVisibleLeafColumns().length}
              aria-multiselectable={props.checkboxSelection || undefined}
              aria-busy={grid.data.isFetching || undefined}
              className="relative min-w-full"
              style={{ width: table.getTotalSize() }}
              onKeyDown={(e) => nav.body.current?.onKeyDown(e)}
              onFocus={(e) => {
                // Clicking or tabbing into a cell (or a widget in it) makes it the position.
                const target = e.target as HTMLElement;
                if (!e.currentTarget.contains(target)) return; // portalled menus
                const cell = target.closest<HTMLElement>("[data-row][data-col]");
                if (cell && e.currentTarget.contains(cell))
                  nav.set({ row: Number(cell.dataset.row), col: Number(cell.dataset.col) });
              }}
            >
              <HeaderRow />
              <GridBody scrollRef={scrollRef} viewportWidth={viewportWidth} />
              <SummaryRow ariaRowIndex={rowCount + 2} />
            </div>
          </div>
          <GridFooter />
          <GridAnnouncer />
        </section>
      </GridNavContext.Provider>
      </GridUiContext.Provider>
    </GridContext.Provider>
  );
}
