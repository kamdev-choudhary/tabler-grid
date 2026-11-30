/**
 * Lazy loading for a `dataSource` grid (`paginationMode="lazy"`): one long list loaded in
 * blocks around what's in view (./lazy-blocks.ts has the rules). Each block is an ordinary
 * request (`page` = block number, `pageSize` = block size), so servers need nothing new.
 *
 * The sort, filters or search changing starts the list over (the grid scrolls to the top);
 * a new `key` or refetch loads the blocks in view again, keeping their rows on screen meanwhile.
 */
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { GRID_MAX_PAGE_SIZE, type GridPage, type GridRequest } from "../contract.ts";
import { useIsomorphicLayoutEffect } from "../state/use-grid-state.ts";
import type { GridServerSource } from "../types/grid.ts";
import { createLazyBlocks } from "./lazy-blocks.ts";

const DEFAULT_STALE_TIME = 30_000;
const NO_ROWS: readonly never[] = [];

/** `blockSize` (default 100), at most what the endpoint serves. */
const blockSizeOf = (source: GridServerSource<unknown> | undefined) =>
  Math.max(1, Math.min(source?.blockSize ?? 100, source?.maxPageSize ?? GRID_MAX_PAGE_SIZE));

/** What the body needs to show a lazy list: rows by position, and where people are. */
export type GridLazyView<T> = {
  rowAt: (index: number) => T | undefined;
  /** The row's block failed to load. */
  failed: (index: number) => boolean;
  blockSize: number;
  /** The rows in view changed (first and last index). */
  setViewport: (start: number, end: number) => void;
};

export function useLazyBlocks<T>(options: {
  source: GridServerSource<T> | undefined;
  request: GridRequest;
  onPageLoad: (page: GridPage<T>) => void;
}) {
  const { source, request } = options;
  const latest = useRef(options);
  useIsomorphicLayoutEffect(() => {
    latest.current = options;
  });
  const blockSize = blockSizeOf(source);

  const [store] = useState(() => {
    const listeners = new Set<() => void>();
    let version = 0;
    const blocks = createLazyBlocks<T>({
      fetch: (page, pageSize, signal) =>
        latest.current.source!.fetchRows({ ...latest.current.request, page, pageSize }, signal),
      config: () => {
        const s = latest.current.source;
        return {
          blockSize: blockSizeOf(s),
          maxBlocks: s?.maxBlocks ?? 10,
          staleTime: s?.staleTime ?? DEFAULT_STALE_TIME,
        };
      },
      onChange: () => {
        version++;
        for (const listener of listeners) listener();
      },
      onLoad: (page) => latest.current.onPageLoad(page),
    });
    return {
      blocks,
      subscribe: (listener: () => void) => {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
      version: () => version,
      /** Which list the blocks belong to (set by the reset effect). */
      list: null as string | null,
    };
  });
  // Re-render whenever the blocks change (their contents are read from the store below).
  useSyncExternalStore(store.subscribe, store.version, store.version);
  const { blocks } = store;

  // What the list is "about": a change starts it over.
  const enabled = source !== undefined;
  const list = JSON.stringify([request.sort, request.filters, request.search, blockSize]);
  useEffect(() => {
    if (!enabled) return;
    store.list = list;
    blocks.reset();
    return () => blocks.stop();
  }, [enabled, list, store, blocks]);

  // A new `key` (compared by value) loads what's in view again.
  const key = JSON.stringify(source?.key ?? null);
  const [loadedKey, setLoadedKey] = useState(key);
  useEffect(() => {
    if (key === loadedKey) return;
    setLoadedKey(key);
    blocks.refresh();
  }, [key, loadedKey, blocks]);

  // Until the reset effect runs, the blocks are the old list's: show nothing of them.
  const current = enabled && store.list === list;
  const rows = current ? blocks.loadedRows() : NO_ROWS;
  const view = useMemo<GridLazyView<T>>(
    () => ({
      rowAt: blocks.rowAt,
      failed: blocks.failed,
      blockSize,
      setViewport: blocks.setViewport,
    }),
    [blocks, blockSize],
  );

  const count = current ? blocks.count() : null;
  const error = current ? blocks.error() : null;
  return {
    rows,
    rowCount: count ?? 0,
    rowCountCapped: current && blocks.atLeast(),
    isLoading: count === null && !error,
    isFetching: !current || blocks.fetching(),
    error,
    /** Retries the failed blocks; with none failed, loads the blocks in view again. */
    refetch: () => (blocks.error() ? blocks.retry() : blocks.refresh()),
    view,
  };
}
