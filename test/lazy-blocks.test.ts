import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { GridPage } from "../src/contract.ts";
import { createLazyBlocks, SETTLE_MS } from "../src/datagrid/data/lazy-blocks.ts";

type Row = { id: number };

/** A pretend endpoint whose answers the test hands out by hand. */
function setup(
  config: Partial<{ blockSize: number; maxBlocks: number; staleTime: number }> = {},
  total = 100_000,
) {
  const calls: {
    block: number;
    signal: AbortSignal;
    done?: boolean;
    answer: (page?: Partial<GridPage<Row>>) => Promise<void>;
    fail: (error: unknown) => Promise<void>;
  }[] = [];
  const onChange = vi.fn();
  const blockSize = config.blockSize ?? 100;
  const store = createLazyBlocks<Row>({
    fetch: (block, size, signal) =>
      new Promise((resolve, reject) => {
        const start = block * size;
        const rows = Array.from(
          { length: Math.max(0, Math.min(size, total - start)) },
          (_, i) => ({ id: start + i }),
        );
        const call: (typeof calls)[number] = {
          block,
          signal,
          answer: async (page) => {
            call.done = true;
            resolve({ rows, rowCount: total, ...page });
            await Promise.resolve();
            await Promise.resolve();
          },
          fail: async (error) => {
            call.done = true;
            reject(error);
            await Promise.resolve();
            await Promise.resolve();
          },
        };
        calls.push(call);
      }),
    config: () => ({ blockSize, maxBlocks: 10, staleTime: 30_000, ...config }),
    onChange,
  });
  const call = (block: number) => calls.findLast((c) => c.block === block)!;
  const requested = () => calls.map((c) => c.block);
  const inFlight = () => calls.filter((c) => !c.signal.aborted && !c.done).map((c) => c.block);
  return { store, calls, call, requested, inFlight, onChange };
}

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe("lazy blocks", () => {
  it("starts with block 0 only, then the block ahead once the count is known", async () => {
    const { store, call, requested } = setup();
    store.reset();
    expect(requested()).toEqual([0]);
    expect(store.count()).toBeNull();
    await call(0).answer();
    expect(store.count()).toBe(100_000);
    expect(store.rowAt(5)).toEqual({ id: 5 });
    expect(store.rowAt(100)).toBeUndefined();
    expect(requested()).toEqual([0, 1]);
  });

  it("loads a jump at once when idle, and blocks only passing by not at all", async () => {
    const { store, call, requested } = setup();
    store.reset();
    await call(0).answer();
    await call(1).answer();
    store.setViewport(50_000, 50_014); // idle: loads now
    expect(requested()).toEqual([0, 1, 500, 501]);
    // Scrolling on quickly: nothing is asked for until it pauses.
    store.setViewport(60_000, 60_014);
    store.setViewport(70_000, 70_014);
    store.setViewport(80_050, 80_064);
    expect(requested()).toEqual([0, 1, 500, 501]);
    vi.advanceTimersByTime(SETTLE_MS - 1);
    expect(requested()).toHaveLength(4);
    vi.advanceTimersByTime(1);
    expect(requested().slice(4)).toEqual([800, 801]);
  });

  it("runs at most two requests, nearest to the view first", async () => {
    const { store, call, requested, inFlight } = setup({ blockSize: 10 });
    store.reset();
    await call(0).answer();
    // The view spans blocks 0-4: 0 is loaded, 1 is the look-ahead already asked for.
    store.setViewport(0, 45);
    expect(inFlight()).toEqual([1, 2]);
    vi.advanceTimersByTime(SETTLE_MS);
    await call(1).answer();
    expect(inFlight()).toEqual([2, 3]);
    await call(2).answer();
    await call(3).answer();
    expect(requested()).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it("aborts requests for blocks that left the view (one block either side is kept)", async () => {
    const { store, call, inFlight } = setup();
    store.reset();
    await call(0).answer();
    const lookAhead = call(1);
    store.setViewport(150, 164); // block 1 is in view now
    expect(lookAhead.signal.aborted).toBe(false);
    vi.advanceTimersByTime(SETTLE_MS);
    store.setViewport(90_000, 90_014);
    expect(lookAhead.signal.aborted).toBe(true);
    // A late answer is ignored.
    await lookAhead.answer();
    expect(store.rowAt(150)).toBeUndefined();
    expect(inFlight()).toEqual([900, 901]);
  });

  it("keeps at most maxBlocks, dropping the ones viewed longest ago", async () => {
    const { store, call } = setup({ maxBlocks: 3 });
    store.reset();
    await call(0).answer();
    await call(1).answer();
    for (const block of [10, 20, 30]) {
      vi.advanceTimersByTime(SETTLE_MS);
      store.setViewport(block * 100, block * 100 + 14);
      await call(block).answer();
      await call(block + 1).answer();
    }
    // In view and its neighbour stay; the rest beyond three blocks went, oldest first.
    expect(store.rowAt(3000)).toBeDefined();
    expect(store.rowAt(3100)).toBeDefined();
    expect(store.rowAt(0)).toBeUndefined();
    expect(store.rowAt(1000)).toBeUndefined();
    expect(store.loadedRows()).toHaveLength(300);
  });

  it("grows a capped or unknown count a block at a time, and a short block ends it", async () => {
    const { store, call } = setup({}, 250);
    store.reset();
    await call(0).answer({ rowCount: 100, rowCountUnknown: true });
    expect(store.count()).toBe(200);
    expect(store.atLeast()).toBe(true);
    await call(1).answer({ rowCount: 200, rowCountUnknown: true });
    expect(store.count()).toBe(300);
    vi.advanceTimersByTime(SETTLE_MS);
    store.setViewport(200, 214);
    await call(2).answer({ rowCount: 250, rowCountUnknown: true }); // 50 rows: the end
    expect(store.count()).toBe(250);
    expect(store.atLeast()).toBe(false);
  });

  it("takes a changed exact count and drops blocks past the new end", async () => {
    const { store, call } = setup();
    store.reset();
    await call(0).answer();
    await call(1).answer({ rowCount: 150 });
    expect(store.count()).toBe(150);
    await call(0); // nothing else
    store.refetch();
    await call(0).answer({ rowCount: 90 });
    expect(store.count()).toBe(90);
    expect(store.rowAt(120)).toBeUndefined();
  });

  it("never retries a failed block by itself; retry loads only failed blocks", async () => {
    const { store, call, requested } = setup();
    store.reset();
    await call(0).answer();
    await call(1).fail(new Error("Down"));
    expect(store.error()).toBeInstanceOf(Error);
    expect(store.failed(150)).toBe(true);
    // Moving about doesn't retry it.
    store.setViewport(10, 24);
    vi.advanceTimersByTime(SETTLE_MS * 3);
    expect(requested()).toEqual([0, 1]);
    store.refetch();
    expect(requested()).toEqual([0, 1, 1]);
    await call(1).answer();
    expect(store.error()).toBeNull();
    expect(store.failed(150)).toBe(false);
  });

  it("refresh keeps the rows in view until their fresh copy arrives and drops the rest", async () => {
    const { store, call, requested } = setup();
    store.reset();
    await call(0).answer();
    await call(1).answer();
    store.setViewport(50_000, 50_014);
    await call(500).answer();
    await call(501).answer();
    vi.advanceTimersByTime(SETTLE_MS);
    store.refetch();
    expect(store.rowAt(50_000)).toEqual({ id: 50_000 });
    expect(store.rowAt(0)).toBeUndefined();
    expect(requested().slice(-2)).toEqual([500, 501]);
  });

  it("loads a stale block again when it's in view", async () => {
    const { store, call, requested } = setup({ staleTime: 1000 });
    store.reset();
    await call(0).answer();
    await call(1).answer();
    vi.advanceTimersByTime(2000);
    store.setViewport(1, 15);
    expect(requested().slice(2)).toEqual([0, 1]);
    expect(store.rowAt(1)).toEqual({ id: 1 }); // still shown meanwhile
  });

  it("a reset starts a new list and ignores the old one's answers", async () => {
    const { store, call, calls } = setup();
    store.reset();
    const old = call(0);
    store.reset();
    expect(old.signal.aborted).toBe(true);
    await old.answer();
    expect(store.count()).toBeNull();
    expect(calls.at(-1)!.block).toBe(0);
  });

  it("stop aborts everything and clears its timer", async () => {
    const { store, call, calls } = setup();
    store.reset();
    await call(0).answer();
    store.setViewport(50_000, 50_014);
    store.setViewport(60_000, 60_014);
    store.stop();
    expect(calls.every((c) => c.signal.aborted || c.block === 0)).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });
});
