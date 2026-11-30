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
 * - At most MAX_IN_FLIGHT requests run at once; the rest wait, those in view first. A request
 *   for a block that left the view (plus one block either side) is aborted.
 * - It keeps at most `maxBlocks` blocks, dropping the ones viewed longest ago, never those in
 *   view. A block older than `staleTime` loads again when it's in view (its rows stay on screen).
 * - A failed block stays failed until `refetch` (no retry loop); its rows show the error.
 */
import type { GridPage } from "../contract.ts";

/** Wait this long after the last scroll before loading blocks scrolled to. */
export const SETTLE_MS = 150;
export const MAX_IN_FLIGHT = 2;

type Block<T> = {
  rows: T[];
  /** When it loaded; 0 when it must load again (a refetch), its rows shown meanwhile. */
  at: number;
  /** When it was last in view (a counter), for dropping the longest unseen. */
  seen: number;
};

export type LazyBlocksOptions<T> = {
  fetch: (block: number, blockSize: number, signal: AbortSignal) => Promise<GridPage<T>>;
  /** Read on every use, so the app's `dataSource` options are always current. */
  config: () => { blockSize: number; maxBlocks: number; staleTime: number };
  /** Something people can see changed (rows, count, loading, errors); `page` when one landed. */
  onChange: (page?: GridPage<T>) => void;
};

export type LazyBlocks<T> = ReturnType<typeof createLazyBlocks<T>>;

export function createLazyBlocks<T>(options: LazyBlocksOptions<T>) {
  const blocks = new Map<number, Block<T>>();
  const errors = new Map<number, unknown>();
  const inFlight = new Map<number, AbortController>();
  /** Counts moves of the view (see Block.seen). */
  let moves = 0;
  /** Null until the first block answers. */
  let count: number | null = null;
  /** The server didn't give an exact total and no short block showed the end yet. */
  let atLeast = false;
  let lastError: unknown = null;
  /** Every loaded row in order; rebuilt only after blocks change. */
  let rows: T[] | null = null;
  let first = 0;
  let last = 0;
  /** 1 scrolling down, -1 up. */
  let direction = 1;
  /** Pending while people scroll; loading waits for it. */
  let settle: ReturnType<typeof setTimeout> | undefined;

  const size = () => options.config().blockSize;
  const blockOf = (index: number) => Math.floor(index / size());
  /** Blocks in view, and one either side (kept, and not aborted). */
  const near = (block: number) => block >= blockOf(first) - 1 && block <= blockOf(last) + 1;

  /**
   * Starts loading what's wanted (the blocks in view, then one ahead), as far as the in-flight
   * limit allows. Not while scrolling, and never a failed block.
   */
  function pump() {
    if (settle !== undefined || count === 0) return;
    const total = count === null ? 1 : Math.ceil(count / size());
    const from = Math.min(blockOf(first), total - 1);
    const to = Math.min(blockOf(last), total - 1);
    const ahead = direction > 0 ? to + 1 : from - 1;
    const { staleTime } = options.config();
    for (let b = from; b <= to + 1 && inFlight.size < MAX_IN_FLIGHT; b++) {
      const block = b > to ? ahead : b;
      const loaded = blocks.get(block);
      if (block < 0 || block >= total || inFlight.has(block) || errors.has(block)) continue;
      if (!loaded || Date.now() - loaded.at >= staleTime) load(block);
    }
  }

  function load(b: number) {
    const controller = new AbortController();
    const blockSize = size();
    inFlight.set(b, controller);
    const done = (page: GridPage<T> | undefined, error?: unknown) => {
      // Aborted: it left the view, or the list started over (an answer from before is ignored).
      if (controller.signal.aborted) return;
      inFlight.delete(b);
      errors.delete(b);
      if (page) {
        blocks.set(b, { rows: page.rows, at: Date.now(), seen: moves });
        setCount(b * blockSize, page, blockSize);
        evict();
      } else {
        errors.set(b, error);
        lastError = error;
      }
      update(page);
    };
    options.fetch(b, blockSize, controller.signal).then(done, (error: unknown) => done(undefined, error));
  }

  /**
   * The list's length after a block answered. An exact total is taken as it is (also when it
   * changed since: rows were added or removed on the server). A capped or unknown total is only
   * a lower bound: a full block reaching it adds a block, so scrolling can go on; a short block
   * is the real end.
   */
  function setCount(start: number, page: GridPage<T>, blockSize: number) {
    const n = page.rows.length;
    const end = start + n;
    const exact = !page.rowCountCapped && !page.rowCountUnknown;
    const known = Math.max(count ?? 0, page.rowCount);
    atLeast = !exact && n === blockSize && (count === null || atLeast || known <= end);
    count = exact ? page.rowCount : n < blockSize ? end : known > end ? known : end + blockSize;
    // Blocks past the end are gone.
    for (const b of blocks.keys()) if (b * blockSize >= count) blocks.delete(b);
  }

  /** Over `maxBlocks` (never fewer than the view needs plus two): drop the longest unseen. */
  function evict() {
    const max = Math.max(options.config().maxBlocks, blockOf(last) - blockOf(first) + 3);
    while (blocks.size > max) {
      let oldest: number | undefined;
      for (const [b, block] of blocks)
        if (!near(b) && (oldest === undefined || block.seen < blocks.get(oldest)!.seen)) oldest = b;
      if (oldest === undefined) return;
      blocks.delete(oldest);
    }
  }

  /** Abort what's in flight (all of it, or what's no longer near the view). */
  function abort(all?: boolean) {
    for (const [b, controller] of inFlight)
      if (all || !near(b)) {
        controller.abort();
        inFlight.delete(b);
      }
  }

  /** Cancels everything running: requests, and the wait for scrolling to pause. */
  function stop() {
    abort(true);
    clearTimeout(settle);
    settle = undefined;
  }

  /** Blocks changed: rebuild the rows, load what's missing, tell the grid. */
  function update(page?: GridPage<T>) {
    rows = null;
    pump();
    options.onChange(page);
  }

  return {
    /** The rows in view changed (first and last index, without overscan). */
    setViewport(start: number, end: number) {
      if (start === first && end === last) return;
      if (start !== first) direction = start > first ? 1 : -1;
      first = start;
      last = Math.max(start, end);
      moves++;
      for (let b = blockOf(first); b <= blockOf(last); b++) {
        const block = blocks.get(b);
        if (block) block.seen = moves;
      }
      const before = inFlight.size;
      abort();
      // Idle until now: load at once. Then wait for the scrolling to pause.
      if (settle === undefined) pump();
      clearTimeout(settle);
      settle = setTimeout(() => {
        settle = undefined;
        pump();
      }, SETTLE_MS);
      if (inFlight.size !== before) options.onChange();
    },
    /** A different list (sort, filters, search): start over from its first block. */
    reset() {
      stop();
      blocks.clear();
      errors.clear();
      count = null;
      atLeast = false;
      last -= first;
      first = 0;
      direction = 1;
      update();
    },
    /**
     * Try the failed blocks again (those in view load now, the others when scrolled to). With
     * none failed, or `all` (a new `key`), load everything again: blocks out of view are
     * dropped, the rows in view stay until their fresh copy arrives.
     */
    refetch(all?: boolean) {
      if (all || errors.size === 0) {
        stop();
        for (const [b, block] of blocks)
          if (near(b)) block.at = 0;
          else blocks.delete(b);
      }
      errors.clear();
      update();
    },
    /** The grid went away: nothing more may run. */
    stop,
    blockSize: size,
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
