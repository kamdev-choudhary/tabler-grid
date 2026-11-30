/**
 * The grid's state, owned by React (one object, see GridState). Starts from the column
 * defaults + `initialState` + the URL; writes changes back to the URL when `syncUrl` is on.
 *
 * Keys the app passes in `state` are controlled: the grid shows the app's value and reports
 * changes through `onStateChange` (as it does for every change), and the app decides whether to
 * take them. Keys the app leaves out are kept here.
 */
import { functionalUpdate, type Updater } from "@tanstack/react-table";
import { useCallback, useEffect, useRef, useState } from "react";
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

const same = (a: unknown, b: unknown) =>
  a === b || JSON.stringify(a) === JSON.stringify(b);

/** `internal` with the app's controlled keys on top. */
function withControlled(
  internal: GridState,
  controlled: Partial<GridState> | undefined,
): GridState {
  if (!controlled) return internal;
  let next = internal;
  for (const key of Object.keys(controlled) as (keyof GridState)[]) {
    const value = controlled[key];
    if (value === undefined || value === internal[key]) continue;
    if (next === internal) next = { ...internal };
    (next as unknown as Record<string, unknown>)[key] = value;
  }
  return next;
}

export function useGridState<T>(options: {
  columns: readonly GridColumn<T>[];
  pageSizeOptions: number[];
  checkboxSelection: boolean;
  detailPanel: boolean;
  initialState?: Partial<GridState>;
  /** Controlled keys. */
  state?: Partial<GridState>;
  onStateChange?: (state: GridState) => void;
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
  const [fromUrl] = useState(() =>
    urlKey
      ? mergeGridState(
          start,
          readUrlState(urlKey),
          options.columns,
          options.pageSizeOptions,
        )
      : start,
  );
  const [internal, setInternal] = useState(fromUrl);
  const state = withControlled(internal, options.state);

  // The state as of the latest change, so several changes in one event build on each other
  // even when the app hasn't passed controlled values back yet.
  const current = useRef(state);
  current.current = state;

  // Changes are reported after render, never while React is rendering (some changes, like
  // clamping the page, happen during render).
  const onStateChange = useRef(options.onStateChange);
  onStateChange.current = options.onStateChange;
  const pending = useRef<GridState | null>(null);
  const [notifyTick, setNotifyTick] = useState(0);
  useEffect(() => {
    const next = pending.current;
    if (!next) return;
    pending.current = null;
    onStateChange.current?.(next);
  }, [notifyTick]);

  const commit = useCallback((next: GridState) => {
    current.current = next;
    pending.current = next;
    setInternal(next);
    setNotifyTick((n) => n + 1);
  }, []);

  // A URL that differs from the start counts as a change, so controlling apps hear about it.
  useEffect(() => {
    if (fromUrl !== start) {
      pending.current = fromUrl;
      setNotifyTick((n) => n + 1);
    }
  }, [fromUrl, start]);

  useEffect(() => {
    if (urlKey) writeUrlState(urlKey, diffGridState(start, state));
  }, [urlKey, start, state]);

  const set = useCallback(
    <K extends keyof GridState>(key: K, updater: Updater<GridState[K]>) => {
      const before = current.current;
      const value = functionalUpdate(updater, before[key]);
      // Equal values change nothing, which also keeps a controlled key the app won't update
      // from re-sending the same change on every render.
      if (same(value, before[key])) return;
      const next = { ...before, [key]: value };
      if (BACK_TO_FIRST_PAGE.has(key) && next.pagination.pageIndex !== 0)
        next.pagination = { ...next.pagination, pageIndex: 0 };
      commit(next);
    },
    [commit],
  );

  const { columns, pageSizeOptions } = options;
  const apply = useCallback(
    (partial: Partial<GridState>) =>
      commit(mergeGridState(start, partial, columns, pageSizeOptions)),
    [start, columns, pageSizeOptions, commit],
  );
  const reset = useCallback(() => commit(start), [start, commit]);
  const diff = useCallback(() => diffGridState(start, state), [start, state]);

  return { state, start, set, apply, reset, diff };
}
