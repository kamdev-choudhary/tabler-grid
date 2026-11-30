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
 * Changing `dataSource.key` (or calling refetch) drops the cache and loads again.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { GridPage, GridRequest } from "../contract.ts";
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
  /** The page on screen belongs to an older request (the new one is loading). */
  isPlaceholder: boolean;
  error: unknown;
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  fetchNextPage: () => void;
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

type PagesState<T> = {
  key: string | null;
  page: GridPage<T> | undefined;
  error: unknown;
  fetching: boolean;
};

type InfiniteState<T> = {
  key: string | null;
  pages: GridPage<T>[];
  error: unknown;
  fetching: boolean;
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
  const sourceRef = useRef(source);
  sourceRef.current = source;
  const sourceKey = JSON.stringify(source?.key ?? null);
  const staleTime = source?.staleTime ?? DEFAULT_STALE_TIME;

  const [refreshCount, setRefreshCount] = useState(0);
  const cache = useRef(new Map<string, { page: GridPage<T>; at: number }>());

  // A new key (or a refetch) makes everything cached stale.
  const lastSourceKey = useRef(sourceKey);
  if (lastSourceKey.current !== sourceKey) {
    lastSourceKey.current = sourceKey;
    cache.current.clear();
  }

  // --- pages --------------------------------------------------------------------------------
  const pageKey = JSON.stringify(request);
  const [pages, setPages] = useState<PagesState<T>>({
    key: null,
    page: undefined,
    error: null,
    fetching: false,
  });

  useEffect(() => {
    if (!enabled || infinite) return;
    const hit = cache.current.get(pageKey);
    if (hit && Date.now() - hit.at < staleTime) {
      setPages({ key: pageKey, page: hit.page, error: null, fetching: false });
      return;
    }
    const controller = new AbortController();
    // Show what's cached (even if stale) while the fresh copy loads.
    setPages((s) =>
      hit
        ? { key: pageKey, page: hit.page, error: null, fetching: true }
        : { ...s, error: null, fetching: true },
    );
    sourceRef.current!.fetchRows(request, controller.signal).then(
      (page) => {
        if (controller.signal.aborted) return;
        cache.current.set(pageKey, { page, at: Date.now() });
        if (cache.current.size > CACHE_SIZE)
          cache.current.delete(cache.current.keys().next().value!);
        setPages({ key: pageKey, page, error: null, fetching: false });
      },
      (error: unknown) => {
        if (isAbort(error, controller.signal)) return;
        setPages((s) => ({ ...s, error, fetching: false }));
      },
    );
    return () => controller.abort();
    // `request` is fully described by `pageKey`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, infinite, pageKey, sourceKey, refreshCount, staleTime]);

  // --- infinite -----------------------------------------------------------------------------
  const infiniteKey = `${listKey(request)}|${sourceKey}|${refreshCount}`;
  const [list, setList] = useState<InfiniteState<T>>({
    key: null,
    pages: [],
    error: null,
    fetching: false,
  });
  const nextController = useRef<AbortController | null>(null);
  const listRef = useRef(list);
  listRef.current = list;

  const loadPage = useCallback(
    (pageIndex: number, key: string, base: GridRequest) => {
      nextController.current?.abort();
      const controller = new AbortController();
      nextController.current = controller;
      setList((s) => ({ ...s, key, error: null, fetching: true }));
      sourceRef.current!.fetchRows({ ...base, page: pageIndex }, controller.signal).then(
        (page) => {
          if (controller.signal.aborted) return;
          setList((s) =>
            s.key === key
              ? { key, pages: [...s.pages.slice(0, pageIndex), page], error: null, fetching: false }
              : s,
          );
        },
        (error: unknown) => {
          if (isAbort(error, controller.signal)) return;
          setList((s) => (s.key === key ? { ...s, error, fetching: false } : s));
        },
      );
    },
    [],
  );

  const requestRef = useRef(request);
  requestRef.current = request;
  useEffect(() => {
    if (!enabled || !infinite) return;
    setList({ key: infiniteKey, pages: [], error: null, fetching: true });
    loadPage(0, infiniteKey, requestRef.current);
    return () => nextController.current?.abort();
  }, [enabled, infinite, infiniteKey, loadPage]);

  const lastPage = list.pages.at(-1);
  const loaded = useMemo(() => list.pages.reduce((n, p) => n + p.rows.length, 0), [list.pages]);
  const hasNextPage =
    lastPage !== undefined && lastPage.rows.length > 0 && loaded < lastPage.rowCount;

  const fetchNextPage = useCallback(() => {
    const current = listRef.current;
    const last = current.pages.at(-1);
    if (current.fetching || current.error || !last || current.key !== infiniteKey) return;
    const count = current.pages.reduce((n, p) => n + p.rows.length, 0);
    if (last.rows.length === 0 || count >= last.rowCount) return;
    loadPage(current.pages.length, infiniteKey, requestRef.current);
  }, [infiniteKey, loadPage]);

  const infiniteRows = useMemo(
    () => (list.pages.length ? list.pages.flatMap((p) => p.rows) : NO_ROWS),
    [list.pages],
  );

  const refetch = useCallback(() => {
    cache.current.clear();
    setRefreshCount((n) => n + 1);
  }, []);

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
    const current = list.key === infiniteKey;
    return {
      page: current ? lastPage : undefined,
      rows: current ? infiniteRows : NO_ROWS,
      isLoading: !current || (list.pages.length === 0 && !list.error),
      isFetching: list.fetching,
      isPlaceholder: false,
      error: current ? list.error : null,
      hasNextPage: current && hasNextPage,
      isFetchingNextPage: current && list.fetching && list.pages.length > 0,
      fetchNextPage,
      refetch,
    };
  }

  return {
    page: pages.page,
    rows: pages.page?.rows ?? NO_ROWS,
    isLoading: pages.page === undefined && !pages.error,
    isFetching: pages.fetching || pages.key !== pageKey,
    isPlaceholder: pages.page !== undefined && pages.key !== pageKey,
    error: pages.error,
    hasNextPage: false,
    isFetchingNextPage: false,
    fetchNextPage: noop,
    refetch,
  };
}

function noop() {}
