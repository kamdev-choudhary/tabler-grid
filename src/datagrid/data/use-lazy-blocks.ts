/**
 * Lazy loading for a `dataSource` grid (`paginationMode="lazy"`): one long list loaded in
 * blocks around what's in view (./lazy-blocks.ts has the rules). Each block is an ordinary
 * request (`page` = block number, `pageSize` = block size), so servers need nothing new.
 *
 * The sort, filters or search changing starts the list over (the grid scrolls to the top);
 * a new `key` or refetch loads the blocks in view again, keeping their rows on screen meanwhile.
 */
import { useEffect, useReducer, useRef, useState } from "react";
import { GRID_MAX_PAGE_SIZE, type GridPage, type GridRequest } from "../contract.ts";
import { useIsomorphicLayoutEffect } from "../state/use-grid-state.ts";
import type { GridServerSource } from "../types/grid.ts";
import { createLazyBlocks, type LazyBlocks } from "./lazy-blocks.ts";

const NO_ROWS: readonly never[] = [];

/** What the body needs to show a lazy list: rows by position, and where people are. */
export type GridLazyView<T> = Pick<
  LazyBlocks<T>,
  "rowAt" | "failed" | "blockSize" | "setViewport"
>;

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
  // Re-render whenever the blocks change (their contents are read from the store below).
  const [, changed] = useReducer((n: number) => n + 1, 0);

  const [blocks] = useState(() =>
    createLazyBlocks<T>({
      fetch: (page, pageSize, signal) =>
        latest.current.source!.fetchRows({ ...latest.current.request, page, pageSize }, signal),
      config: () => {
        const s = latest.current.source;
        return {
          // Default 100, at most what the endpoint serves.
          blockSize: Math.max(1, Math.min(s?.blockSize ?? 100, s?.maxPageSize ?? GRID_MAX_PAGE_SIZE)),
          maxBlocks: s?.maxBlocks ?? 10,
          staleTime: s?.staleTime ?? 30_000,
        };
      },
      onChange: (page) => {
        if (page) latest.current.onPageLoad(page);
        changed();
      },
    }),
  );

  // What the list is "about": a change starts it over. Until the effect has done that, the
  // blocks are the old list's, and none of them is shown.
  const enabled = source !== undefined;
  const list = JSON.stringify([request.sort, request.filters, request.search, source?.blockSize, source?.maxPageSize]);
  const shownList = useRef<string | null>(null);
  useEffect(() => {
    if (!enabled) return;
    shownList.current = list;
    blocks.reset();
    return blocks.stop;
  }, [enabled, list, blocks]);

  // A new `key` (compared by value) loads everything again.
  const key = JSON.stringify(source?.key ?? null);
  const loadedKey = useRef(key);
  useEffect(() => {
    if (key === loadedKey.current) return;
    loadedKey.current = key;
    blocks.refetch(true);
  }, [key, blocks]);

  // oxlint-disable-next-line react-hooks/refs -- set by the effect above, which re-renders
  const current = enabled && shownList.current === list;
  const count = current ? blocks.count() : null;
  const error = current ? blocks.error() : null;
  return {
    rows: current ? blocks.loadedRows() : NO_ROWS,
    rowCount: count ?? 0,
    rowCountCapped: current && blocks.atLeast(),
    isLoading: count === null && !error,
    isFetching: !current || blocks.fetching(),
    error,
    /** Retries the failed blocks; with none failed, loads the blocks in view again. */
    refetch: () => blocks.refetch(),
    view: blocks as GridLazyView<T>,
  };
}
