/**
 * Run options for tinybench (via Vitest's `bench`). Heavy benchmarks (100k rows, renders) take
 * fewer minimum iterations so the suite stays a couple of minutes; light ones get the default
 * 64 so their means settle.
 */
export const LIGHT = { time: 1000, warmupTime: 250 };
export const HEAVY = { time: 2000, warmupTime: 500, iterations: 10, warmupIterations: 3 };

/** Keeps results reachable so the engine can't drop the work as dead code. */
export let sink: unknown;
export function consume(value: unknown) {
  sink = value;
}

/**
 * Runs `fn` n times per sample. Single calls of a few microseconds are mostly timer noise and
 * GC pauses; a batch gives a mean that holds still between runs. Divide by n for one call.
 */
export function times(n: number, fn: () => unknown): () => void {
  return () => {
    for (let i = 0; i < n; i++) sink = fn();
  };
}
