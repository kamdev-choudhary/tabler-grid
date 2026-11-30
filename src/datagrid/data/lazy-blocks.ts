/**
 * Lazy loading (`paginationMode="lazy"`): the rows of one long list, loaded in blocks of
 * `blockSize` as people scroll to them. Plain TypeScript with no React, so the scheduling can be
 * tested on its own; ./use-lazy-blocks.ts connects it to the grid.
 *
 * - The list is as long as the server's rowCount from the start, so the scrollbar covers every
 *   row; rows not loaded yet show as placeholders.
 * - It loads the blocks in view and one more in the scroll direction. While people scroll, it
 *   waits until the scrolling pauses (SETTLE_MS) before asking for anything new, so blocks only
 *   passing by aren't loaded. When it was idle, the first move loads straight away.
 * - At most MAX_IN_FLIGHT requests run at once; the rest wait, nearest to the view first. A
 *   request for a block that left the view (plus one block either side) is aborted.
 * - It keeps at most `maxBlocks` blocks, dropping the ones viewed longest ago, never those in
 *   view. A block older than `staleTime` loads again when it's in view (its rows stay on screen).
 * - A failed block stays failed until `retry` (no retry loop); its rows show the error.
 */
import type { GridPage } from "../contract.ts";

/** Wait this long after the last scroll before loading blocks scrolled to. */
export const SETTLE_MS = 150;
export const MAX_IN_FLIGHT = 2;

type Block<T> = {
  rows: T[];
  at: number;
  /** Loaded before a refresh: shown until the fresh copy replaces it. */
  old?: boolean;
};

export type LazyBlocksOptions<T> = {
  fetch: (block: number, blockSize: number, signal: AbortSignal) => Promise<GridPage<T>>;
  /** Read on every use, so the app's `dataSource` options are always current. */
  config: () => { blockSize: number; maxBlocks: number; staleTime: number };
  /** Something people can see changed (rows, count, loading, errors). */
  onChange: () => void;
  /** Each block as it lands (the endpoint's page, for onPageLoad). */
  onLoad?: (page: GridPage<T>) => void;
};

export type LazyBlocks<T> = ReturnType<typeof createLazyBlocks<T>>;

export function createLazyBlocks<T>(options: LazyBlocksOptions<T>) {
  const blocks = new Map<number, Block<T>>();
  const errors = new Map<number, unknown>();
  const inFlight = new Map<number, AbortController>();
  /** When each block was last in view (a counter), for dropping the oldest. */
  const viewed = new Map<number, number>();
  let viewCount = 0;
  /** Null until the first block answers. */
  let count: number | null = null;
  /** The server didn't give an exact total: count is what's known so far. */
  let atLeast = false;
  /** A short block showed where the list ends. */
  let ended = false;
  let lastError: unknown = null;
  /** Every loaded row in order; rebuilt only after blocks change. */
  let rows: T[] | null = null;
  let first = 0;
  let last = 0;
  /** 1 scrolling down, -1 up. */
  let direction = 1;
  /** Pending while people scroll; loading waits for it. */
  let settle: ReturnType<typeof setTimeout> | undefined;
  /** Bumped by reset and refresh: answers to older requests are ignored. */
  let epoch = 0;

  const size = () => options.config().blockSize;
  const blockOf = (index: number) => Math.floor(index / size());
  /** Blocks in view, and one either side (kept, and not aborted). */
  const near = (block: number) => block >= blockOf(first) - 1 && block <= blockOf(last) + 1;
  const changed = () => options.onChange();

  /** Blocks to load now, nearest to the view first: those in view, then one ahead. */
  function wanted(): number[] {
    if (count === 0) return [];
    const total = count === null ? 1 : Math.ceil(count / size());
    const from = Math.min(blockOf(first), total - 1);
    const to = Math.min(blockOf(last), total - 1);
    const middle = (from + to) / 2;
    const list: number[] = [];
    for (let b = from; b <= to; b++) list.push(b);
    list.sort((a, b) => Math.abs(a - middle) - Math.abs(b - middle));
    const ahead = direction > 0 ? to + 1 : from - 1;
    if (ahead >= 0 && ahead < total) list.push(ahead);
    return list;
  }

  /** Starts what's wanted, as far as the in-flight limit allows. Not while scrolling. */
  function pump() {
    if (settle !== undefined) return;
    const { staleTime } = options.config();
    for (const b of wanted()) {
      if (inFlight.size >= MAX_IN_FLIGHT) break;
      const block = blocks.get(b);
      const fresh = block && !block.old && Date.now() - block.at < staleTime;
      if (!fresh && !inFlight.has(b) && !errors.has(b)) load(b);
    }
  }

  function load(b: number) {
    const controller = new AbortController();
    const mine = epoch;
    const blockSize = size();
    inFlight.set(b, controller);
    const ours = () => !controller.signal.aborted && mine === epoch;
    options.fetch(b, blockSize, controller.signal).then(
      (page) => {
        if (!ours()) return;
        inFlight.delete(b);
        errors.delete(b);
        blocks.set(b, { rows: page.rows, at: Date.now() });
        rows = null;
        setCount(b * blockSize, page, blockSize);
        evict();
        options.onLoad?.(page);
        changed();
        pump();
      },
      (error: unknown) => {
        if (!ours()) return;
        inFlight.delete(b);
        errors.set(b, error);
        lastError = error;
        changed();
        pump();
      },
    );
  }

  /**
   * The list's length after a block answered. An exact total is taken as it is (also when it
   * changed since: rows were added or removed on the server). A capped or unknown total is only
   * a lower bound: a full block reaching it adds a block, so scrolling can go on; a short block
   * is the real end.
   */
  function setCount(start: number, page: GridPage<T>, blockSize: number) {
    const end = start + page.rows.length;
    const exact = !page.rowCountCapped && !page.rowCountUnknown;
    const known = Math.max(count ?? 0, page.rowCount);
    ended = !exact && (page.rows.length < blockSize || (ended && known > end));
    if (exact) count = page.rowCount;
    else if (page.rows.length < blockSize) count = end;
    else count = known > end ? known : end + blockSize;
    atLeast = !exact && !ended;
    // Blocks past the end are gone.
    for (const b of blocks.keys()) if (b * blockSize >= count) blocks.delete(b);
  }

  /** Over `maxBlocks` (never fewer than the view needs plus two): drop the longest unseen. */
  function evict() {
    const span = blockOf(last) - blockOf(first) + 1;
    const max = Math.max(options.config().maxBlocks, span + 2);
    while (blocks.size > max) {
      let oldest: number | undefined;
      for (const b of blocks.keys())
        if (!near(b) && (oldest === undefined || (viewed.get(b) ?? 0) < (viewed.get(oldest) ?? 0)))
          oldest = b;
      if (oldest === undefined) return;
      blocks.delete(oldest);
    }
  }

  /** Abort what's in flight (all of it, or what's no longer near the view). */
  function abort(all: boolean) {
    for (const [b, controller] of inFlight)
      if (all || !near(b)) {
        controller.abort();
        inFlight.delete(b);
      }
  }

  return {
    /** The rows in view changed (first and last index, without overscan). */
    setViewport(start: number, end: number) {
      if (start === first && end === last) return;
      if (start !== first) direction = start > first ? 1 : -1;
      first = start;
      last = Math.max(start, end);
      viewCount++;
      for (let b = blockOf(first); b <= blockOf(last); b++) viewed.set(b, viewCount);
      const before = inFlight.size;
      abort(false);
      // Idle until now: load at once. Then wait for the scrolling to pause.
      if (settle === undefined) pump();
      clearTimeout(settle);
      settle = setTimeout(() => {
        settle = undefined;
        pump();
      }, SETTLE_MS);
      if (inFlight.size !== before) changed();
    },
    /** A different list (sort, filters, search): start over from its first block. */
    reset() {
      epoch++;
      abort(true);
      clearTimeout(settle);
      settle = undefined;
      blocks.clear();
      rows = null;
      errors.clear();
      viewed.clear();
      count = null;
      atLeast = ended = false;
      last -= first;
      first = 0;
      direction = 1;
      pump();
      changed();
    },
    /**
     * Load again (new `key`, or refetch): blocks out of view are dropped, the rows in view stay
     * until their fresh copy arrives.
     */
    refresh() {
      epoch++;
      abort(true);
      errors.clear();
      for (const [b, block] of blocks)
        if (near(b)) blocks.set(b, { ...block, old: true });
        else blocks.delete(b);
      rows = null;
      pump();
      changed();
    },
    /** Try the failed blocks again (those in view load now, the others when scrolled to). */
    retry() {
      errors.clear();
      pump();
      changed();
    },
    /** The grid went away: nothing more may run. */
    stop() {
      epoch++;
      abort(true);
      clearTimeout(settle);
      settle = undefined;
    },
    rowAt: (index: number): T | undefined => blocks.get(blockOf(index))?.rows[index % size()],
    /** The block holding this row failed to load (and has no older rows to show). */
    failed: (index: number) => errors.has(blockOf(index)) && !blocks.has(blockOf(index)),
    /** Every loaded row, in list order. */
    loadedRows: (): T[] =>
      (rows ??= [...blocks.keys()].sort((a, b) => a - b).flatMap((b) => blocks.get(b)!.rows)),
    count: () => count,
    atLeast: () => atLeast,
    error: () => (errors.size > 0 ? lastError : null),
    fetching: () => inFlight.size > 0,
  };
}
