/**
 * The grid's state, owned by React (one object, see GridState). Starts from the column
 * defaults + `initialState`; the URL (`syncUrl`) is read after the first render (in a layout
 * effect, before paint), so a server-rendered grid hydrates with the same state it rendered.
 * Changes are written back to the URL when `syncUrl` is on.
 *
 * Keys the app passes in `state` are controlled: the grid shows the app's value and reports
 * changes through `onStateChange` (as it does for every change), and the app decides whether to
 * take them. Keys the app leaves out are kept here.
 *
 * When the set of column fields or the `stateKey` changes after mount (columns that arrive
 * asynchronously, a grid reused for another list), the starting state is derived again from the
 * new columns, `initialState` and the URL; whatever people changed since stays on top.
 */
import { functionalUpdate, type Updater } from "@tanstack/react-table";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type DependencyList,
  type EffectCallback,
} from "react";
import type { GridColumn } from "../types/column.ts";
import type { GridState } from "../types/grid.ts";
import { defaultGridState, diffGridState, mergeGridState } from "./grid-state.ts";
import { readUrlState, writeUrlState } from "./url-state.ts";

/**
 * useLayoutEffect in the browser (runs before paint), useEffect on the server (where neither
 * runs). Checked per call, never at module level, so the module imports anywhere.
 */
export function useIsomorphicLayoutEffect(
  effect: EffectCallback,
  deps?: DependencyList,
): void {
  // The branch is the same for the life of the process, so the hook order never changes.
  // oxlint-disable-next-line react-hooks/rules-of-hooks
  (typeof window === "undefined" ? useEffect : useLayoutEffect)(effect, deps);
}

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

/**
 * `internal` with the app's controlled keys on top. Apps usually pass `state` inline (new
 * objects every render): a key equal by value to the previous result keeps the previous object,
 * and when nothing changed the previous state object itself comes back, so memos and effects
 * keyed on the state don't run on every render.
 */
function withControlled(
  internal: GridState,
  controlled: Partial<GridState> | undefined,
  previous: GridState | null,
): GridState {
  let next = internal;
  if (controlled)
    for (const key of Object.keys(controlled) as (keyof GridState)[]) {
      const value = controlled[key];
      if (value === undefined || value === internal[key]) continue;
      const kept = previous && same(previous[key], value) ? previous[key] : value;
      if (kept === internal[key]) continue;
      if (next === internal) next = { ...internal };
      (next as unknown as Record<string, unknown>)[key] = kept;
    }
  if (
    previous &&
    next !== previous &&
    (Object.keys(next) as (keyof GridState)[]).every((key) => next[key] === previous[key])
  )
    return previous;
  return next;
}

/** What the state is derived from: re-derived when either changes. */
type Baseline = {
  /** The column fields, sorted (the set, not the order). */
  fields: string;
  /** The URL parameter read, if any. */
  urlKey: string | undefined;
  /** Whether the URL (or the columns) have been applied for these keys. */
  ready: boolean;
  /** The URL's state as read (unfiltered), reused when the columns change. */
  fromUrl: unknown;
  /** Defaults from the columns + `initialState` (what Reset goes back to). */
  start: GridState;
  /** `start` + the URL: people's changes are measured from here. */
  base: GridState;
};

const fieldsKey = <T,>(columns: readonly GridColumn<T>[]) =>
  JSON.stringify(columns.map((c) => c.field).sort());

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
  const fields = fieldsKey(options.columns);

  const makeStart = (columns: readonly GridColumn<T>[]) =>
    mergeGridState(
      defaultGridState(columns, {
        pageSize: options.pageSizeOptions[0] ?? 25,
        checkboxSelection: options.checkboxSelection,
        detailPanel: options.detailPanel,
      }),
      options.initialState,
      columns,
      options.pageSizeOptions,
    );

  // The first render (also on the server) uses only the columns and initialState; the URL is
  // read in a layout effect below, so hydration sees the markup the server made.
  const [baseline, setBaseline] = useState<Baseline>(() => {
    const start = makeStart(options.columns);
    return { fields, urlKey, ready: urlKey === undefined, fromUrl: undefined, start, base: start };
  });
  const { start } = baseline;
  const [internal, setInternal] = useState(baseline.start);
  const previousState = useRef<GridState | null>(null);
  const state = withControlled(internal, options.state, previousState.current);

  // The state as of the latest change, so several changes in one event build on each other
  // even when the app hasn't passed controlled values back yet.
  const current = useRef(state);
  current.current = state;
  const latest = useRef(options);
  useIsomorphicLayoutEffect(() => {
    previousState.current = state;
    latest.current = options;
  });

  // Changes are reported after render, never while React is rendering.
  const pending = useRef<GridState | null>(null);
  const [notifyTick, setNotifyTick] = useState(0);
  useEffect(() => {
    const next = pending.current;
    if (!next) return;
    pending.current = null;
    latest.current.onStateChange?.(next);
  }, [notifyTick]);

  const commit = useCallback((next: GridState) => {
    current.current = next;
    pending.current = next;
    setInternal(next);
    setNotifyTick((n) => n + 1);
  }, []);

  // Mount (URL), and later changes to the column set or the stateKey: derive the start again,
  // keep what people changed since, and report the result like any other change.
  useIsomorphicLayoutEffect(() => {
    if (baseline.fields === fields && baseline.urlKey === urlKey && baseline.ready) return;
    const { columns, pageSizeOptions } = latest.current;
    const nextStart = baseline.fields === fields ? baseline.start : makeStart(columns);
    // The URL as read for this key (it's since been rewritten from the filtered state).
    const fromUrl = !urlKey
      ? undefined
      : baseline.ready && baseline.urlKey === urlKey
        ? baseline.fromUrl
        : readUrlState(urlKey);
    const nextBase = mergeGridState(nextStart, fromUrl, columns, pageSizeOptions);
    const changed = diffGridState(baseline.base, current.current);
    const next = mergeGridState(nextBase, changed, columns, pageSizeOptions);
    setBaseline({ fields, urlKey, ready: true, fromUrl, start: nextStart, base: nextBase });
    if (!same(next, current.current)) commit(next);
    // makeStart reads the latest options; only these keys decide when to derive again.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [baseline, fields, urlKey, commit]);

  useEffect(() => {
    // Not before the URL was read for this key, nor before there are columns (that would erase
    // state about columns that haven't arrived yet).
    if (urlKey && baseline.ready && baseline.urlKey === urlKey && baseline.fields !== "[]")
      writeUrlState(urlKey, diffGridState(start, state));
  }, [urlKey, baseline, start, state]);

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
