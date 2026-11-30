import { cn } from "../../../cn.ts";
import { useGrid } from "../../core/context.ts";
import type { GridTableColumn } from "../../core/features.ts";
import { columnAlign, formatAggregate } from "../../core/format.ts";
import { formatCount, gridLocale } from "../../core/locale.ts";
import type { GridContextValue } from "../../core/use-data-grid.ts";
import { ALIGN_CLASS, columnStyle, pinnedEdgeClass } from "../../utils/style.ts";

/** The columns of the summary row, or null when the grid has none (also for aria-rowcount). */
export function summaryColumns(grid: GridContextValue): GridTableColumn[] | null {
  const { table, columns, serverSide, data } = grid;
  if (serverSide || data.rows.length === 0 || !columns.some((c) => c.aggregation))
    return null;
  const leafColumns = [
    ...table.getStartVisibleLeafColumns(),
    ...table.getCenterVisibleLeafColumns(),
    ...table.getEndVisibleLeafColumns(),
  ];
  return leafColumns.some((c) => c.columnDef.meta?.column?.aggregation)
    ? leafColumns
    : null;
}

/**
 * Totals of the filtered rows for columns with `aggregation`, stuck to the bottom of the
 * scrolling area. Client-side grids only (a server grid has only one page loaded). The grid's
 * last row (`ariaRowIndex`).
 */
export function SummaryRow({ ariaRowIndex }: { ariaRowIndex: number }) {
  const grid = useGrid();
  const { text } = grid;
  const locale = gridLocale(grid);
  const leafColumns = summaryColumns(grid);
  if (!leafColumns) return null;

  return (
    <div role="rowgroup" className="sticky bottom-0 z-10">
      <div
        role="row"
        aria-rowindex={ariaRowIndex}
        className="flex h-10 border-t bg-card text-sm"
      >
        {leafColumns.map((column, i) => {
          const def = column.columnDef.meta?.column;
          const aggregation = def?.aggregation;
          const value = column.getAggregationValue();
          return (
            <div
              key={column.id}
              role="gridcell"
              aria-colindex={i + 1}
              style={columnStyle(column)}
              className={cn(
                "flex h-full shrink-0 items-center gap-1.5 overflow-hidden bg-card px-4",
                def && ALIGN_CLASS[columnAlign(def)],
                pinnedEdgeClass(column),
              )}
            >
              {def && aggregation && (
                <>
                  <span className="text-xs text-muted-foreground">
                    {text.aggregations[aggregation]}
                  </span>
                  <span className="truncate font-medium text-foreground tabular-nums">
                    {aggregation === "count"
                      ? formatCount(Number(value ?? 0), locale)
                      : formatAggregate(def, value, text, locale)}
                  </span>
                </>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
