import { useVirtualizer } from "@tanstack/react-virtual";
import {
  useEffect,
  useState,
  type FocusEvent,
  type KeyboardEvent,
  type RefObject,
} from "react";
import { useGrid } from "../../core/context.ts";
import { GridOverlay } from "../overlays/grid-overlay.tsx";
import { GridRow } from "./grid-row.tsx";

/** Load the next page when this close to the end (infinite mode). */
const LOAD_MORE_THRESHOLD = 10;

/**
 * The rows, virtualized: only rows near the visible area are in the DOM, so thousands of rows
 * scroll smoothly. Also handles keyboard navigation between cells (arrows, Home/End,
 * PageUp/PageDown, Enter or F2 to edit, Space to select).
 */
export function GridBody({
  scrollRef,
  viewportWidth,
}: {
  scrollRef: RefObject<HTMLDivElement | null>;
  viewportWidth: number;
}) {
  const { table, data, infinite, rowHeight, editing, byField, props } =
    useGrid();
  const rows = table.getRowModel().rows;
  const [active, setActive] = useState({ row: 0, col: 1 });

  // No React Compiler in this repo; TanStack Virtual's fresh functions are expected.
  // oxlint-disable-next-line react/incompatible-library
  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => rowHeight,
    getItemKey: (index) => rows[index]?.id ?? index,
    overscan: 8,
  });

  // Row height changes with density: measure again.
  useEffect(() => virtualizer.measure(), [rowHeight, virtualizer]);

  const items = virtualizer.getVirtualItems();
  const lastIndex = items.at(-1)?.index ?? -1;
  useEffect(() => {
    if (
      infinite &&
      data.hasNextPage &&
      lastIndex >= rows.length - LOAD_MORE_THRESHOLD
    )
      data.fetchNextPage();
  }, [infinite, data, lastIndex, rows.length]);

  if (rows.length === 0)
    return (
      <div role="rowgroup">
        <GridOverlay viewportWidth={viewportWidth} />
      </div>
    );

  const columnCount =
    table.getStartVisibleLeafColumns().length +
    table.getCenterVisibleLeafColumns().length +
    table.getEndVisibleLeafColumns().length;

  const focusCell = (row: number, col: number) => {
    const next = {
      row: Math.max(0, Math.min(rows.length - 1, row)),
      col: Math.max(1, Math.min(columnCount, col)),
    };
    setActive(next);
    virtualizer.scrollToIndex(next.row, { align: "auto" });
    requestAnimationFrame(() =>
      scrollRef.current
        ?.querySelector<HTMLElement>(
          `[data-row="${next.row}"][data-col="${next.col}"]`,
        )
        ?.focus(),
    );
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    if (target.getAttribute("role") !== "gridcell") return;
    const { row, col } = active;
    const page = Math.max(
      1,
      Math.floor((scrollRef.current?.clientHeight ?? 400) / rowHeight) - 1,
    );
    const moves: Record<string, () => void> = {
      ArrowDown: () => focusCell(row + 1, col),
      ArrowUp: () => focusCell(row - 1, col),
      ArrowRight: () => focusCell(row, col + 1),
      ArrowLeft: () => focusCell(row, col - 1),
      PageDown: () => focusCell(row + page, col),
      PageUp: () => focusCell(row - page, col),
      Home: () =>
        e.ctrlKey || e.metaKey ? focusCell(0, 1) : focusCell(row, 1),
      End: () =>
        e.ctrlKey || e.metaKey
          ? focusCell(rows.length - 1, columnCount)
          : focusCell(row, columnCount),
    };
    const move = moves[e.key];
    if (move) {
      e.preventDefault();
      move();
      return;
    }
    const current = rows[row];
    if (!current) return;
    if (e.key === "Enter" || e.key === "F2") {
      if (current.getIsGrouped()) {
        e.preventDefault();
        current.toggleExpanded();
        return;
      }
      const field = cellField(col);
      const def = field ? byField.get(field) : undefined;
      const editable =
        typeof def?.editable === "function"
          ? def.editable(current.original)
          : def?.editable;
      if (def && editable) {
        e.preventDefault();
        editing.start(current.id, def.field);
      } else if (props.onRowClick) {
        e.preventDefault();
        props.onRowClick(current.original);
      }
    } else if (e.key === " " && current.getCanSelect()) {
      e.preventDefault();
      current.toggleSelected();
    }
  };

  /** Field of the n-th visible column (1-based). */
  const cellField = (col: number) =>
    [
      ...table.getStartVisibleLeafColumns(),
      ...table.getCenterVisibleLeafColumns(),
      ...table.getEndVisibleLeafColumns(),
    ][col - 1]?.id;

  // Clicking a cell makes it the keyboard position.
  const onFocus = (e: FocusEvent<HTMLDivElement>) => {
    const cell = (e.target as HTMLElement).closest<HTMLElement>(
      "[data-row][data-col]",
    );
    if (!cell) return;
    const next = {
      row: Number(cell.dataset.row),
      col: Number(cell.dataset.col),
    };
    if (next.row !== active.row || next.col !== active.col) setActive(next);
  };

  return (
    <div
      role="rowgroup"
      className="relative"
      style={{ height: virtualizer.getTotalSize() }}
      onKeyDown={onKeyDown}
      onFocus={onFocus}
    >
      {items.map((item) => {
        const row = rows[item.index]!;
        return (
          <GridRow
            key={row.id}
            row={row}
            rowIndex={item.index}
            activeCol={active.row === item.index ? active.col : null}
            viewportWidth={viewportWidth}
            measureRef={virtualizer.measureElement}
            style={{ transform: `translateY(${item.start}px)` }}
          />
        );
      })}
    </div>
  );
}
