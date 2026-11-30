import { cn } from "../../../cn.ts";
import { useEffect, useRef, type CSSProperties, type Ref } from "react";
import { useGrid } from "../../core/context.ts";
import type { GridRow as GridRowType } from "../../core/features.ts";
import { GridCell } from "./grid-cell.tsx";

/**
 * How long a click on an editable cell waits for a second click: a double-click opens the
 * editor, and mustn't also open the row.
 */
export const ROW_CLICK_DELAY = 250;

/** One row (group header or data row) and, when expanded, its detail panel. */
export function GridRow({
  row,
  rowIndex,
  ariaRowIndex,
  activeCol,
  viewportWidth,
  style,
  measureRef,
}: {
  row: GridRowType;
  rowIndex: number;
  /** Position among all rows (header = 1), across pages. */
  ariaRowIndex: number;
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

  const clickTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(clickTimer.current), []);
  const rowClickable = Boolean(props.onRowClick) && !grouped;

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
        aria-rowindex={ariaRowIndex}
        aria-selected={row.getCanSelect() ? selected : undefined}
        aria-expanded={row.getCanExpand() ? row.getIsExpanded() : undefined}
        data-selected={selected}
        onClick={
          rowClickable
            ? (e) => {
                // React events bubble through portals: a click in a cell's menu or dialog
                // (rendered elsewhere in the page) isn't a click on the row.
                if (!e.currentTarget.contains(e.target as Node)) return;
                // The second click of a double-click is the same intent as the first.
                if (e.detail > 1) return;
                const open = () => props.onRowClick?.(row.original);
                // On an editable cell a double-click edits: wait to see if one is coming.
                if ((e.target as HTMLElement).closest('[data-editable="true"]')) {
                  clearTimeout(clickTimer.current);
                  clickTimer.current = setTimeout(open, ROW_CLICK_DELAY);
                  return;
                }
                open();
              }
            : undefined
        }
        onDoubleClick={
          rowClickable ? () => clearTimeout(clickTimer.current) : undefined
        }
        className={cn(
          "group/row flex border-b text-sm transition-colors duration-150 ease-standard hover:bg-(--grid-row-hover)",
          selected &&
            "bg-(--grid-row-selected) hover:bg-(--grid-row-selected-hover)",
          grouped && "bg-muted/40",
          rowClickable && "cursor-pointer",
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
