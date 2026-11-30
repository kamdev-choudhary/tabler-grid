import { cn } from "../../../cn.ts";
import { useGrid } from "../../core/context.ts";
import { columnAlign, formatAggregate } from "../../core/format.ts";
import type { GridAggregation } from "../../types/column.ts";
import { ALIGN_CLASS, columnStyle, pinnedEdgeClass } from "../../utils/style.ts";

const LABELS: Record<GridAggregation, string> = {
  sum: "Total",
  avg: "Average",
  min: "Min",
  max: "Max",
  count: "Count",
};

/**
 * Totals of the filtered rows for columns with `aggregation`, stuck to the bottom of the
 * scrolling area. Client-side grids only (a server grid has only one page loaded).
 */
export function SummaryRow() {
  const { table, columns, serverSide, data } = useGrid();
  if (
    serverSide ||
    data.rows.length === 0 ||
    !columns.some((c) => c.aggregation)
  )
    return null;

  const leafColumns = [
    ...table.getStartVisibleLeafColumns(),
    ...table.getCenterVisibleLeafColumns(),
    ...table.getEndVisibleLeafColumns(),
  ];
  if (!leafColumns.some((c) => c.columnDef.meta?.column?.aggregation))
    return null;

  return (
    <div role="rowgroup" className="sticky bottom-0 z-10">
      <div
        role="row"
        className="flex h-10 border-t bg-card text-sm"
      >
        {leafColumns.map((column) => {
          const def = column.columnDef.meta?.column;
          const aggregation = def?.aggregation;
          return (
            <div
              key={column.id}
              role="gridcell"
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
                    {LABELS[aggregation]}
                  </span>
                  <span className="truncate font-medium text-foreground tabular-nums">
                    {aggregation === "count"
                      ? String(column.getAggregationValue() ?? 0)
                      : formatAggregate(def, column.getAggregationValue())}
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
