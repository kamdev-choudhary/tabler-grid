import { cn } from "../../../cn.ts";
import { IconTriangleAlert } from "../../../icons/glyphs.ts";
import { useEffect, useRef, type CSSProperties, type ReactNode, type Ref } from "react";
import { useGrid } from "../../core/context.ts";
import type { GridRow as GridRowType } from "../../core/features.ts";
import { PlaceholderCells, TryAgain } from "../overlays/grid-overlay.tsx";
import { GridCell } from "./grid-cell.tsx";

/**
 * How long a click on an editable cell waits for a second click: a double-click opens the
 * editor, and mustn't also open the row.
 */
export const ROW_CLICK_DELAY = 250;

/**
 * One row (group header or data row) and, when expanded, its detail panel.
 *
 * Lazy mode, without `row`: a row whose block isn't loaded yet (placeholder bars, busy), or whose
 * block failed. Same height and cells as a real row, so the keyboard can land on it and nothing
 * jumps when the rows arrive; nothing in it can be selected, edited or opened. A failed block
 * shows "Couldn't load rows N–M" with Try again on its first row in view (`failed` is that text);
 * its other rows are blank (`failed` is "").
 */
export function GridRow({
  row,
  failed = null,
  rowIndex,
  ariaRowIndex,
  activeCol,
  viewportWidth,
  style,
  measureRef,
}: {
  row: GridRowType | undefined;
  failed?: string | null;
  rowIndex: number;
  /** Position among all rows (header = 1), across pages. */
  ariaRowIndex: number;
  /** Column of the keyboard-active cell when it's in this row. */
  activeCol: number | null;
  viewportWidth: number;
  style: CSSProperties;
  measureRef: Ref<HTMLDivElement>;
}) {
  const { props, rowHeight, table } = useGrid();
  const clickTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(clickTimer.current), []);
  const wrap = (content: ReactNode) => (
    <div ref={measureRef} data-index={rowIndex} style={style} className="absolute start-0 w-full">
      {content}
    </div>
  );

  if (!row) {
    const cell = (col: number) => ({
      role: "gridcell",
      tabIndex: activeCol === col ? 0 : -1,
      "aria-colindex": col,
      "data-row": rowIndex,
      "data-col": col,
    });
    return wrap(
      <div
        role="row"
        aria-rowindex={ariaRowIndex}
        aria-busy={failed === null || undefined}
        data-placeholder=""
        className="flex border-b"
        style={{ height: rowHeight }}
      >
        {failed === null ? (
          <PlaceholderCells row={rowIndex} cellProps={cell} />
        ) : (
          // One cell across the row; it stands in for whichever column the keyboard is on.
          <div
            {...cell(activeCol ?? 1)}
            aria-colindex={1}
            aria-colspan={table.getVisibleLeafColumns().length}
            className="sticky start-0 flex items-center gap-2 px-4 text-[0.8125rem] text-destructive outline-none focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:ring-inset"
            style={{ width: viewportWidth || "100%" }}
          >
            {failed && (
              <>
                <IconTriangleAlert size={16} aria-hidden="true" />
                <span className="truncate">{failed}</span>
                <TryAgain small />
              </>
            )}
          </div>
        )}
      </div>,
    );
  }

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

  const rowClickable = Boolean(props.onRowClick) && !grouped;

  return wrap(
    <>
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
    </>,
  );
}
