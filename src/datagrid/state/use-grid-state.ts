/**
 * The grid's state, owned by React (one object, see GridState). Starts from the column
 * defaults + `initialState` + the URL; writes changes back to the URL when `syncUrl` is on.
 */
import { functionalUpdate, type Updater } from "@tanstack/react-table";
import { useCallback, useEffect, useState } from "react";
import type { GridColumn } from "../types/column.ts";
import type { GridState } from "../types/grid.ts";
import { defaultGridState, diffGridState, mergeGridState } from "./grid-state.ts";
import { readUrlState, writeUrlState } from "./url-state.ts";

/** Changing these shows the first page again (the old page may no longer exist). */
const BACK_TO_FIRST_PAGE: ReadonlySet<keyof GridState> = new Set([
  "sorting",
  "filters",
  "search",
  "grouping",
]);

export type GridStateApi = {
  state: GridState;
  /** The state the grid started with (Reset goes back to it). */
  start: GridState;
  set: <K extends keyof GridState>(
    key: K,
    updater: Updater<GridState[K]>,
  ) => void;
  /** Replace the state with `start` + a partial state (a saved view). */
  apply: (partial: Partial<GridState>) => void;
  reset: () => void;
  /** What differs from `start` (what a saved view stores). */
  diff: () => Partial<GridState>;
};

export function useGridState<T>(options: {
  columns: readonly GridColumn<T>[];
  pageSizeOptions: number[];
  checkboxSelection: boolean;
  detailPanel: boolean;
  initialState?: Partial<GridState>;
  stateKey?: string;
  syncUrl: boolean;
}): GridStateApi {
  const { stateKey, syncUrl } = options;
  const urlKey = syncUrl && stateKey ? stateKey : undefined;

  // Decided once, on mount: later changes to the columns don't reset what people did.
  const [start] = useState(() =>
    mergeGridState(
      defaultGridState(options.columns, {
        pageSize: options.pageSizeOptions[0] ?? 25,
        checkboxSelection: options.checkboxSelection,
        detailPanel: options.detailPanel,
      }),
      options.initialState,
      options.columns,
      options.pageSizeOptions,
    ),
  );
  const [state, setState] = useState(() =>
    urlKey
      ? mergeGridState(
          start,
          readUrlState(urlKey),
          options.columns,
          options.pageSizeOptions,
        )
      : start,
  );

  useEffect(() => {
    if (urlKey) writeUrlState(urlKey, diffGridState(start, state));
  }, [urlKey, start, state]);

  const set = useCallback(
    <K extends keyof GridState>(key: K, updater: Updater<GridState[K]>) =>
      setState((current) => {
        const value = functionalUpdate(updater, current[key]);
        if (value === current[key]) return current;
        const next = { ...current, [key]: value };
        if (BACK_TO_FIRST_PAGE.has(key) && next.pagination.pageIndex !== 0)
          next.pagination = { ...next.pagination, pageIndex: 0 };
        return next;
      }),
    [],
  );

  const { columns, pageSizeOptions } = options;
  const apply = useCallback(
    (partial: Partial<GridState>) =>
      setState(mergeGridState(start, partial, columns, pageSizeOptions)),
    [start, columns, pageSizeOptions],
  );
  const reset = useCallback(() => setState(start), [start]);
  const diff = useCallback(() => diffGridState(start, state), [start, state]);

  return { state, start, set, apply, reset, diff };
}
