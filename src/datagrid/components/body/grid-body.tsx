import { defaultRangeExtractor, useVirtualizer, type Range } from "@tanstack/react-virtual";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  type KeyboardEvent,
  type RefObject,
} from "react";
import { useGrid } from "../../core/context.ts";
import { formatCount, gridLocale } from "../../core/locale.ts";
import type { GridRow as GridRowType } from "../../core/features.ts";
import { summaryColumns } from "../footer/summary-row.tsx";
import { GridOverlay } from "../overlays/grid-overlay.tsx";
import {
  isTextField,
  useActiveCell,
  useGridNav,
  WIDGET_SELECTOR,
} from "./grid-nav.ts";
import { GridRow } from "./grid-row.tsx";
import { PlaceholderRow } from "./placeholder-row.tsx";

/** Load the next page when this close to the end (infinite mode). */
const LOAD_MORE_THRESHOLD = 10;
/** The sticky header and summary rows (h-10), kept clear when scrolling a row into view. */
const BAR_HEIGHT = 40;
/** Renders after a keyboard move to wait for the target cell before giving up. */
const FOCUS_ATTEMPTS = 10;

/**
 * The rows, virtualized: only rows near the visible area are in the DOM, so thousands of rows
 * scroll smoothly. Also the grid's keyboard model (registered with DataGrid, which listens on the
 * whole grid so the header row takes part):
 *
 * - one tab stop: the active cell (header or body); widgets inside cells are not tab stops
 * - arrows, Home/End (Ctrl for the corners), PageUp/PageDown; ArrowUp from the first row goes
 *   to the header row
 * - Enter or F2 edits an editable cell; on a cell with a widget (checkbox, toggle, menu button),
 *   Enter activates it and F2 focuses it; Escape in a widget goes back to its cell
 * - Enter on other cells opens the row (onRowClick); Space selects it
 * - ArrowRight/ArrowLeft expand and collapse a group row; Enter toggles it
 * - header cells: Enter sorts (Shift adds to the sort), Alt+ArrowDown or F2 opens the column menu
 *
 * Lazy mode (`data.lazy`): every row of the list has its place from the start, so the scrollbar
 * covers them all; rows whose block isn't loaded are placeholders (the keyboard can land on them,
 * and focus moves to the real cell when the block arrives). The rows in view are reported with
 * `setViewport`, which decides what to load.
 */
export function GridBody({
  scrollRef,
  viewportWidth,
}: {
  scrollRef: RefObject<HTMLDivElement | null>;
  viewportWidth: number;
}) {
  const grid = useGrid();
  const { table, data, infinite, rowHeight, editing, byField, props } = grid;
  const nav = useGridNav();
  const stored = useActiveCell(nav);
  const { rows, rowsById } = table.getRowModel();
  const lazy = data.lazy;
  // Lazy: the whole list's length; the table holds only the loaded rows.
  const count = lazy ? data.rowCount : rows.length;
  const rowAt = (index: number): GridRowType | undefined => {
    if (!lazy) return rows[index];
    const original = lazy.rowAt(index);
    return original === undefined ? undefined : rowsById[props.getRowId(original)];
  };
  const columns = [
    ...table.getStartVisibleLeafColumns(),
    ...table.getCenterVisibleLeafColumns(),
    ...table.getEndVisibleLeafColumns(),
  ];
  const columnCount = columns.length;

  // Rows and columns come and go (filters, paging, hiding): keep the position on a real cell.
  const clampRow = (row: number) =>
    count === 0 ? -1 : Math.max(-1, Math.min(count - 1, row));
  const clampCol = (col: number) => Math.max(1, Math.min(columnCount, col));
  const active = { row: clampRow(stored.row), col: clampCol(stored.col) };

  // The active row stays rendered even when scrolled far away, so the focused cell isn't
  // removed from under the keyboard and Tab comes back to it.
  const activeRow = active.row;
  const rangeExtractor = useCallback(
    (range: Range) => {
      const indexes = defaultRangeExtractor(range);
      if (activeRow < 0 || activeRow >= range.count || indexes.includes(activeRow))
        return indexes;
      return [...indexes, activeRow].toSorted((a, b) => a - b);
    },
    [activeRow],
  );

  const hasSummary = summaryColumns(grid) !== null;
  // No React Compiler in this repo; TanStack Virtual's fresh functions are expected.
  // oxlint-disable-next-line react/incompatible-library
  const virtualizer = useVirtualizer({
    count,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => rowHeight,
    // Lazy rows are keyed by position: a placeholder and the row replacing it share a place.
    getItemKey: (index) => (lazy ? index : (rows[index]?.id ?? index)),
    overscan: 8,
    rangeExtractor,
    // Item offsets don't include the sticky header above the rows: keep a row scrolled to the
    // bottom clear of the header's height and of the sticky summary row.
    scrollPaddingEnd: BAR_HEIGHT + (hasSummary ? BAR_HEIGHT : 0),
  });

  // Row height changes with density: measure again.
  useEffect(() => virtualizer.measure(), [rowHeight, virtualizer]);

  const items = virtualizer.getVirtualItems();
  const lastIndex = items.at(-1)?.index ?? -1;

  // Lazy: what's in view decides which blocks load.
  const viewStart = virtualizer.range?.startIndex ?? 0;
  const viewEnd = virtualizer.range?.endIndex ?? 0;
  useEffect(() => lazy?.setViewport(viewStart, viewEnd), [lazy, viewStart, viewEnd]);
  // Lazy: a new sort, filter or search starts the list over, from the top.
  const restarting = Boolean(lazy) && data.isLoading;
  useEffect(() => {
    if (!restarting) return;
    virtualizer.scrollToOffset(0);
    if ((nav?.get().row ?? 0) > 0) nav?.set({ row: 0, col: nav.get().col });
  }, [restarting, virtualizer, nav]);
  useEffect(() => {
    if (
      infinite &&
      data.hasNextPage &&
      lastIndex >= rows.length - LOAD_MORE_THRESHOLD
    )
      data.fetchNextPage();
  }, [infinite, data, lastIndex, rows.length]);

  // The tab stop: the active cell, or the first rendered row's when the active row isn't in
  // the DOM (before the virtualizer has measured).
  let tabRow = active.row;
  if (tabRow >= 0 && !items.some((item) => item.index === tabRow))
    tabRow = items[0]?.index ?? -1;

  // A far jump renders the target row first: focus it once it's there.
  const pendingFocus = useRef(0);
  useEffect(() => {
    if (pendingFocus.current <= 0) return;
    pendingFocus.current -= 1;
    const cell = scrollRef.current?.querySelector<HTMLElement>(
      `[data-row="${active.row}"][data-col="${active.col}"]`,
    );
    if (!cell) return;
    pendingFocus.current = 0;
    if (document.activeElement !== cell) cell.focus();
  });

  // Content from renderCell (links, buttons) mustn't add tab stops: the grid has one.
  const bodyRef = useRef<HTMLDivElement>(null);

  // Lazy: a focused row is replaced when its block arrives (or is dropped from memory). Focus
  // then falls to the page: put it back on the same cell.
  const hadFocus = useRef(false);
  useLayoutEffect(() => {
    if (!lazy) return;
    const focused = document.activeElement;
    if (hadFocus.current && (!focused || focused === document.body))
      bodyRef.current
        ?.querySelector<HTMLElement>(`[data-row="${active.row}"][data-col="${active.col}"]`)
        ?.focus({ preventScroll: true });
    hadFocus.current = Boolean(bodyRef.current?.contains(document.activeElement));
  });
  useLayoutEffect(() => {
    for (const el of bodyRef.current?.querySelectorAll<HTMLElement>(
      `[role="gridcell"][data-row] :is(${WIDGET_SELECTOR})`,
    ) ?? []) {
      if (el.tabIndex !== -1 && !el.closest("[data-cell-editor]")) el.tabIndex = -1;
    }
  });

  const focusCell = (row: number, col: number) => {
    const next = { row: clampRow(row), col: clampCol(col) };
    nav?.set(next);
    pendingFocus.current = FOCUS_ATTEMPTS;
    if (next.row >= 0) virtualizer.scrollToIndex(next.row, { align: "auto" });
    // Already rendered: focus now (the effect only runs when something re-renders).
    const cell = scrollRef.current?.querySelector<HTMLElement>(
      `[data-row="${next.row}"][data-col="${next.col}"]`,
    );
    if (cell) {
      pendingFocus.current = 0;
      cell.focus();
    }
  };

  /** Field of the n-th visible column (1-based). */
  const cellField = (col: number) => columns[col - 1]?.id;

  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    if (e.defaultPrevented) return;
    const target = e.target as HTMLElement;
    // React events bubble through portals: keys in a cell's menu aren't keys on the grid.
    if (!e.currentTarget.contains(target)) return;
    const cell = target.closest<HTMLElement>("[data-row][data-col]");
    if (!cell || !e.currentTarget.contains(cell)) return;
    const row = Number(cell.dataset.row);
    const col = Number(cell.dataset.col);

    if (target !== cell) {
      // In a widget inside the cell: Escape goes back to the cell, the rest is the widget's.
      if (e.key === "Escape") {
        e.preventDefault();
        focusCell(row, col);
      }
      return;
    }

    const page = Math.max(
      1,
      Math.floor((scrollRef.current?.clientHeight ?? 400) / rowHeight) - 2,
    );
    const lastRow = count - 1;
    const corner = e.ctrlKey || e.metaKey;

    // Header cells: sort, the column menu, select all.
    if (row < 0) {
      const column = columns[col - 1];
      const menuButton = cell.querySelector<HTMLElement>("[aria-haspopup]");
      if ((e.key === "ArrowDown" && e.altKey) || e.key === "F2" || e.key === "ContextMenu" || (e.key === "F10" && e.shiftKey)) {
        if (!menuButton) return;
        e.preventDefault();
        menuButton.focus();
        menuButton.click();
        return;
      }
      if (e.key === "Enter" || e.key === " ") {
        const checkbox = cell.querySelector<HTMLInputElement>('input[type="checkbox"]');
        if (checkbox) {
          e.preventDefault();
          checkbox.click();
        } else if (column?.getCanSort()) {
          e.preventDefault();
          column.toggleSorting(undefined, e.shiftKey);
        }
        return;
      }
    }

    const current = row >= 0 ? rowAt(row) : undefined;
    // Columns run right to left in an RTL layout: so do the arrows.
    const rtl =
      (e.key === "ArrowRight" || e.key === "ArrowLeft") &&
      getComputedStyle(cell).direction === "rtl";
    // Group rows open and close with the arrows, from the cell with their toggle.
    if (
      current?.getIsGrouped() &&
      (e.key === "ArrowRight" || e.key === "ArrowLeft") &&
      cell.querySelector("[data-group-toggle]")
    ) {
      // "Forward" in reading direction opens.
      const open = (e.key === "ArrowRight") !== rtl;
      if (open !== current.getIsExpanded()) {
        e.preventDefault();
        current.toggleExpanded(open);
        return;
      }
    }

    const moves: Record<string, () => void> = {
      ArrowDown: () => focusCell(row + 1, col),
      ArrowUp: () => {
        if (row >= 0) focusCell(row - 1, col);
      },
      ArrowRight: () => focusCell(row, col + (rtl ? -1 : 1)),
      ArrowLeft: () => focusCell(row, col + (rtl ? 1 : -1)),
      PageDown: () => focusCell(Math.min(lastRow, Math.max(0, row + page)), col),
      PageUp: () => focusCell(row <= 0 ? -1 : Math.max(0, row - page), col),
      Home: () => (corner ? focusCell(row < 0 ? -1 : 0, 1) : focusCell(row, 1)),
      End: () =>
        corner
          ? focusCell(row < 0 ? -1 : lastRow, columnCount)
          : focusCell(row, columnCount),
    };
    const move = moves[e.key];
    if (move) {
      e.preventDefault();
      move();
      return;
    }

    if (!current) {
      // A lazy block that failed: Enter is its Try again.
      if (e.key === "Enter") cell.querySelector<HTMLElement>(WIDGET_SELECTOR)?.click();
      return;
    }
    if (e.key === "Enter" || e.key === "F2") {
      if (current.getIsGrouped()) {
        e.preventDefault();
        if (e.key === "Enter") current.toggleExpanded();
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
        return;
      }
      // A checkbox, detail toggle or menu button: that's what Enter means here.
      const widget = cell.querySelector<HTMLElement>(WIDGET_SELECTOR);
      if (widget) {
        e.preventDefault();
        widget.focus();
        if (e.key === "Enter") widget.click();
        return;
      }
      if (e.key === "Enter" && props.onRowClick) {
        e.preventDefault();
        props.onRowClick(current.original);
      }
    } else if (e.key === " " && current.getCanSelect()) {
      e.preventDefault();
      current.toggleSelected();
    }
  };

  // DataGrid listens on the whole grid (header included) and hands keys to this.
  useLayoutEffect(() => {
    if (!nav) return;
    nav.body.current = { onKeyDown, focusCell };
    return () => {
      nav.body.current = null;
    };
  });

  // Absolute row numbers: the header is row 1, and pages continue where the last one ended.
  const { pageIndex, pageSize } = grid.grid.state.pagination;
  const rowOffset = (infinite ? 0 : pageIndex * pageSize) + 2;

  if (count === 0)
    return (
      <div role="rowgroup" ref={bodyRef}>
        <GridOverlay viewportWidth={viewportWidth} columnCount={columnCount} />
      </div>
    );

  const failedShown = new Set<number>();
  const locale = gridLocale(grid);
  return (
    <div
      ref={bodyRef}
      role="rowgroup"
      className="relative"
      style={{ height: virtualizer.getTotalSize() }}
    >
      {items.map((item) => {
        const row = rowAt(item.index);
        const shared = {
          rowIndex: item.index,
          ariaRowIndex: rowOffset + item.index,
          activeCol: tabRow === item.index ? active.col : null,
          viewportWidth,
          measureRef: virtualizer.measureElement,
          style: { transform: `translateY(${item.start}px)` },
        };
        if (row) return <GridRow key={item.key} row={row} {...shared} />;
        // Not loaded (lazy). A failed block says so on its first row in view.
        let failed: string | null = null;
        if (lazy?.failed(item.index)) {
          const size = lazy.blockSize();
          const block = Math.floor(item.index / size);
          failed = failedShown.has(block)
            ? ""
            : grid.text.rowsFailed(
                formatCount(block * size + 1, locale),
                formatCount(Math.min(count, (block + 1) * size), locale),
              );
          failedShown.add(block);
        }
        return <PlaceholderRow key={item.key} failed={failed} {...shared} />;
      })}
    </div>
  );
}

/** For the header row: which column holds the tab stop, if the header does. */
export function useHeaderTabStop(columnCount: number): number | null {
  const { table, data } = useGrid();
  const nav = useGridNav();
  const stored = useActiveCell(nav);
  const noRows = (data.lazy ? data.rowCount : table.getRowModel().rows.length) === 0;
  if (stored.row >= 0 && !noRows) return null;
  return Math.max(1, Math.min(columnCount, stored.col));
}
