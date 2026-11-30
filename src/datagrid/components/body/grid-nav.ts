/**
 * The keyboard position of one grid: which cell is the grid's single tab stop. Row -1 is the
 * header row; columns count from 1, like aria-colindex.
 *
 * A tiny store rather than React state in DataGrid, so moving between cells re-renders the
 * header and body only, not the toolbar and footer.
 */
import {
  createContext,
  useContext,
  useSyncExternalStore,
  type KeyboardEvent,
} from "react";

export type CellPos = { row: number; col: number };

/** What GridBody registers: it owns the rows and the virtualizer the moves need. */
export type GridBodyNav = {
  onKeyDown: (e: KeyboardEvent<HTMLElement>) => void;
  focusCell: (row: number, col: number) => void;
};

export type GridNavStore = {
  get: () => CellPos;
  set: (next: CellPos) => void;
  subscribe: (listener: () => void) => () => void;
  /** Moves keyboard focus to a cell once it's rendered (scrolling it into view first). */
  focusCell: (row: number, col: number) => void;
  body: { current: GridBodyNav | null };
};

export function createGridNavStore(): GridNavStore {
  let active: CellPos = { row: 0, col: 1 };
  const listeners = new Set<() => void>();
  const body: GridNavStore["body"] = { current: null };
  return {
    get: () => active,
    set: (next) => {
      if (next.row === active.row && next.col === active.col) return;
      active = next;
      for (const listener of listeners) listener();
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    focusCell: (row, col) => body.current?.focusCell(row, col),
    body,
  };
}

export const GridNavContext = createContext<GridNavStore | null>(null);

export const useGridNav = () => useContext(GridNavContext);

/** The keyboard position as stored (GridBody clamps it to the rows and columns there are). */
export function useActiveCell(store: GridNavStore | null): CellPos {
  return useSyncExternalStore(
    store?.subscribe ?? noSubscribe,
    store?.get ?? defaultPos,
    store?.get ?? defaultPos,
  );
}

const DEFAULT_POS: CellPos = { row: 0, col: 1 };
const defaultPos = () => DEFAULT_POS;
const noSubscribe = () => () => {};

/** Focusable things inside a cell (its widgets), in DOM order. */
export const WIDGET_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([role="gridcell"]):not([role="columnheader"])';

/** A field where Escape and arrows belong to the text, not the grid. */
export const isTextField = (el: Element) =>
  el instanceof HTMLTextAreaElement ||
  el instanceof HTMLSelectElement ||
  (el instanceof HTMLInputElement &&
    !["checkbox", "radio", "button", "submit", "reset"].includes(el.type)) ||
  (el instanceof HTMLElement && el.isContentEditable);
