/**
 * Loads server pages for a `dataSource`, with no data library: the app brings any fetch
 * function. Per grid, it
 *
 * - caches pages by request for `staleTime`, so going back a page is instant;
 * - keeps the previous page on screen while the next one loads;
 * - aborts the request that's no longer wanted, so a slow old answer never replaces a newer one;
 * - in infinite mode, appends pages as the grid asks for more, and starts over when the
 *   sort, filters or search change.
 *
 * Changing `dataSource.key` (or calling refetch) starts a new generation: cached pages of the
 * old one are never used again, and an answer to an old-generation request is never cached as
 * fresh. The rows on screen stay until the new answer replaces them (both modes).
 *
 * Errors: the failed request's error is reported (`error`) while the last rows stay on screen,
 * and nothing counts as fetching any more. `refetch` then retries exactly what failed (the page,
 * or in infinite mode the next page); without an error it reloads everything.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { GridPage, GridRequest } from "../contract.ts";
import { useIsomorphicLayoutEffect } from "../state/use-grid-state.ts";
import type { GridServerSource } from "../types/grid.ts";

const DEFAULT_STALE_TIME = 30_000;
const CACHE_SIZE = 50;

export type ServerData<T> = {
  /** The page on screen (pages mode) or the last page loaded (infinite). */
  page: GridPage<T> | undefined;
  /** Infinite mode: every loaded row, in order. */
  rows: readonly T[];
  /** Nothing to show yet. */
  isLoading: boolean;
  /** Any request in flight. */
  isFetching: boolean;
  /** The page on screen belongs to an older request (the new one is loading, or failed). */
  isPlaceholder: boolean;
  /** The current request failed (rows of an earlier one may still be on screen). */
  error: unknown;
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  fetchNextPage: () => void;
  /** Retries what failed, or (no error) reloads everything. */
  refetch: () => void;
};

const NO_ROWS: readonly never[] = [];

const isAbort = (error: unknown, signal: AbortSignal) =>
  signal.aborted || (error instanceof Error && error.name === "AbortError");

/** The request without its page: what an infinite list is "about". */
function listKey(request: GridRequest): string {
  const { page: _page, ...rest } = request;
  return JSON.stringify(rest);
}

type CacheEntry<T> = { page: GridPage<T>; at: number; generation: string };

type PagesState<T> = {
  /** The request (generation + page key) this state is about. */
  key: string | null;
  page: GridPage<T> | undefined;
  /** The request `page` answered. */
  pageFor: string | null;
  error: unknown;
  fetching: boolean;
};

type InfiniteState<T> = {
  list: string | null;
  generation: string | null;
  pages: GridPage<T>[];
  error: unknown;
  fetching: boolean;
  /** The page being loaded, or the one that failed. */
  loading: number;
  /** `pages` belong to an earlier generation (kept on screen until page 0 arrives). */
  stale: boolean;
};

export function useServerData<T>(options: {
  source: GridServerSource<T> | undefined;
  request: GridRequest;
  infinite: boolean;
}): ServerData<T> {
  const { source, request, infinite } = options;
  const enabled = source !== undefined;

  // The source object is usually written inline: read its functions through a ref, and
  // only refetch when its `key` changes.
  const sourceKey = JSON.stringify(source?.key ?? null);
  const staleTime = source?.staleTime ?? DEFAULT_STALE_TIME;
  const [refreshCount, setRefreshCount] = useState(0);
  const [retryCount, setRetryCount] = useState(0);
  const generation = `${sourceKey}#${refreshCount}`;
  const pageKey = JSON.stringify(request);
  const fullKey = `${generation}\n${pageKey}`;
  const list = listKey(request);

  const sourceRef = useRef(source);
  const requestRef = useRef(request);
  const generationRef = useRef(generation);
  useIsomorphicLayoutEffect(() => {
    sourceRef.current = source;
    requestRef.current = request;
    generationRef.current = generation;
  });

  const cache = useRef(new Map<string, CacheEntry<T>>());

  // --- pages --------------------------------------------------------------------------------
  const [pages, setPages] = useState<PagesState<T>>({
    key: null,
    page: undefined,
    pageFor: null,
    error: null,
    fetching: false,
  });
  const pagesRef = useRef(pages);
  useIsomorphicLayoutEffect(() => {
    pagesRef.current = pages;
  });

  useEffect(() => {
    if (!enabled || infinite) return;
    for (const [key, entry] of cache.current)
      if (entry.generation !== generation) cache.current.delete(key);
    const hit = cache.current.get(pageKey);
    if (hit && Date.now() - hit.at < staleTime) {
      setPages({ key: fullKey, page: hit.page, pageFor: fullKey, error: null, fetching: false });
      return;
    }
    const controller = new AbortController();
    // Show what's cached (even if stale) while the fresh copy loads; otherwise keep the page on
    // screen (it becomes a placeholder).
    setPages((s) =>
      hit
        ? { key: fullKey, page: hit.page, pageFor: fullKey, error: null, fetching: true }
        : { ...s, key: fullKey, error: null, fetching: true },
    );
    sourceRef.current!.fetchRows(requestRef.current, controller.signal).then(
      (page) => {
        // An answer for a generation that's no longer current (it landed after a new key or a
        // refetch rendered, before this effect was cleaned up) is neither cached nor shown.
        if (controller.signal.aborted || generationRef.current !== generation) return;
        cache.current.delete(pageKey);
        cache.current.set(pageKey, { page, at: Date.now(), generation });
        if (cache.current.size > CACHE_SIZE)
          cache.current.delete(cache.current.keys().next().value!);
        setPages({ key: fullKey, page, pageFor: fullKey, error: null, fetching: false });
      },
      (error: unknown) => {
        if (isAbort(error, controller.signal)) return;
        // Settled: the request is the current one, with an error; the last page stays visible.
        setPages((s) => ({ ...s, key: fullKey, error, fetching: false }));
      },
    );
    return () => controller.abort();
    // `request` is fully described by `pageKey`, the source by `generation`.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, infinite, fullKey, staleTime, retryCount]);

  // --- infinite -----------------------------------------------------------------------------
  const [listState, setList] = useState<InfiniteState<T>>({
    list: null,
    generation: null,
    pages: [],
    error: null,
    fetching: false,
    loading: 0,
    stale: false,
  });
  const listRef = useRef(listState);
  useIsomorphicLayoutEffect(() => {
    listRef.current = listState;
  });
  const nextController = useRef<AbortController | null>(null);

  const loadPage = useCallback(
    (pageIndex: number, forList: string, forGeneration: string, base: GridRequest) => {
      nextController.current?.abort();
      const controller = new AbortController();
      nextController.current = controller;
      const ours = (s: InfiniteState<T>) =>
        s.list === forList && s.generation === forGeneration;
      setList((s) => (ours(s) ? { ...s, error: null, fetching: true, loading: pageIndex } : s));
      sourceRef.current!.fetchRows({ ...base, page: pageIndex }, controller.signal).then(
        (page) => {
          if (controller.signal.aborted) return;
          setList((s) =>
            ours(s)
              ? {
                  ...s,
                  pages: [...s.pages.slice(0, pageIndex), page],
                  error: null,
                  fetching: false,
                  stale: false,
                }
              : s,
          );
        },
        (error: unknown) => {
          if (isAbort(error, controller.signal)) return;
          setList((s) => (ours(s) ? { ...s, error, fetching: false } : s));
        },
      );
    },
    [],
  );

  useEffect(() => {
    if (!enabled || !infinite) return;
    // A new generation of the same list (refetch, new key) keeps its rows on screen until the
    // first page of the new one replaces them; a different list starts empty.
    setList((s) => ({
      list,
      generation,
      pages: s.list === list ? s.pages : [],
      error: null,
      fetching: true,
      loading: 0,
      stale: s.list === list && s.pages.length > 0,
    }));
    loadPage(0, list, generation, requestRef.current);
    return () => nextController.current?.abort();
  }, [enabled, infinite, list, generation, loadPage]);

  const current = listState.list === list && listState.generation === generation;
  const sameList = listState.list === list;
  const lastPage = listState.pages.at(-1);
  const loaded = useMemo(
    () => listState.pages.reduce((n, p) => n + p.rows.length, 0),
    [listState.pages],
  );
  const hasNextPage =
    lastPage !== undefined && lastPage.rows.length > 0 && loaded < lastPage.rowCount;

  const fetchNextPage = useCallback(() => {
    const s = listRef.current;
    // Not while anything loads, and not after an error: the body asks on every render near the
    // end, so retrying here would hammer a failing server. `refetch` retries the failed page.
    if (s.list !== list || s.generation !== generation || s.fetching || s.error || s.stale)
      return;
    const last = s.pages.at(-1);
    if (!last) return;
    const count = s.pages.reduce((n, p) => n + p.rows.length, 0);
    if (last.rows.length === 0 || count >= last.rowCount) return;
    loadPage(s.pages.length, list, generation, requestRef.current);
  }, [list, generation, loadPage]);

  const infiniteRows = useMemo(
    () => (listState.pages.length ? listState.pages.flatMap((p) => p.rows) : NO_ROWS),
    [listState.pages],
  );

  const refetch = useCallback(() => {
    if (infinite) {
      const s = listRef.current;
      if (s.error && s.list === list && s.generation === generation && !s.fetching) {
        loadPage(s.loading, list, generation, requestRef.current);
        return;
      }
    } else {
      const s = pagesRef.current;
      if (s.error && s.key === fullKey && !s.fetching) {
        setRetryCount((n) => n + 1);
        return;
      }
    }
    setRefreshCount((n) => n + 1);
  }, [infinite, list, generation, fullKey, loadPage]);

  if (!enabled)
    return {
      page: undefined,
      rows: NO_ROWS,
      isLoading: false,
      isFetching: false,
      isPlaceholder: false,
      error: null,
      hasNextPage: false,
      isFetchingNextPage: false,
      fetchNextPage: noop,
      refetch: noop,
    };

  if (infinite) {
    const error = current ? listState.error : null;
    return {
      page: sameList ? lastPage : undefined,
      rows: sameList ? infiniteRows : NO_ROWS,
      isLoading: !sameList || (listState.pages.length === 0 && !error),
      isFetching: !current || listState.fetching,
      // Rows of the previous generation while the first page of the new one loads.
      isPlaceholder: sameList && (!current || listState.stale),
      error,
      hasNextPage: current && !listState.stale && hasNextPage,
      isFetchingNextPage: current && listState.fetching && listState.loading > 0,
      fetchNextPage,
      refetch,
    };
  }

  const settled = pages.key === fullKey;
  return {
    page: pages.page,
    rows: pages.page?.rows ?? NO_ROWS,
    isLoading: pages.page === undefined && !(settled && pages.error),
    isFetching: !settled || pages.fetching,
    isPlaceholder: pages.page !== undefined && pages.pageFor !== fullKey,
    error: settled ? pages.error : null,
    hasNextPage: false,
    isFetchingNextPage: false,
    fetchNextPage: noop,
    refetch,
  };
}

function noop() {}
