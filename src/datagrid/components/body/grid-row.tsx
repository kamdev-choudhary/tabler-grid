import { cn } from "../../../cn.ts";
import type { CSSProperties, Ref } from "react";
import { useGrid } from "../../core/context.ts";
import type { GridRow as GridRowType } from "../../core/features.ts";
import { GridCell } from "./grid-cell.tsx";

/** One row (group header or data row) and, when expanded, its detail panel. */
export function GridRow({
  row,
  rowIndex,
  activeCol,
  viewportWidth,
  style,
  measureRef,
}: {
  row: GridRowType;
  rowIndex: number;
  /** Column of the keyboard-active cell when it's in this row. */
  activeCol: number | null;
  viewportWidth: number;
  style: CSSProperties;
  measureRef: Ref<HTMLDivElement>;
}) {
  const { props, rowHeight } = useGrid();
  const cells = [
    ...row.getStartVisibleCells(),
    ...row.getCenterVisibleCells(),
    ...row.getEndVisibleCells(),
  ];
  const grouped = row.getIsGrouped();
  const selected = row.getIsSelected();
  const detail =
    !grouped && row.getIsExpanded() && props.renderDetailPanel
      ? props.renderDetailPanel(row.original)
      : null;

  return (
    <div
      ref={measureRef}
      data-index={rowIndex}
      style={style}
      className="absolute start-0 w-full"
    >
      {/* Keyboard: Enter on any cell opens the row (handled in GridBody). */}
      {/* oxlint-disable-next-line jsx-a11y/click-events-have-key-events */}
      <div
        role="row"
        aria-rowindex={rowIndex + 2}
        aria-selected={row.getCanSelect() ? selected : undefined}
        aria-expanded={row.getCanExpand() ? row.getIsExpanded() : undefined}
        data-selected={selected}
        onClick={
          props.onRowClick && !grouped
            ? (e) => {
                // React events bubble through portals: a click in a cell's menu or dialog
                // (rendered elsewhere in the page) isn't a click on the row.
                if (!e.currentTarget.contains(e.target as Node)) return;
                props.onRowClick?.(row.original);
              }
            : undefined
        }
        className={cn(
          "group/row flex border-b text-sm transition-colors duration-150 ease-standard hover:bg-(--grid-row-hover)",
          selected &&
            "bg-(--grid-row-selected) hover:bg-(--grid-row-selected-hover)",
          grouped && "bg-muted/40",
          props.onRowClick && !grouped && "cursor-pointer",
          !grouped && props.getRowClassName?.(row.original),
        )}
        style={{ height: rowHeight }}
      >
        {cells.map((cell, i) => (
          <GridCell
            key={cell.id}
            cell={cell}
            rowIndex={rowIndex}
            colIndex={i + 1}
            active={activeCol === i + 1}
          />
        ))}
      </div>
      {detail && (
        <div
          className="sticky start-0 border-b bg-muted/30 p-4"
          style={{ width: viewportWidth || "100%" }}
        >
          {detail}
        </div>
      )}
    </div>
  );
}
