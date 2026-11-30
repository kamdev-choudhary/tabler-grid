/**
 * Benchmarks: `pnpm bench` (readable tables) and `pnpm bench:ci` (JSON for bench/compare.mjs).
 * See bench/README.md.
 *
 * Two projects:
 * - "core": pure functions in node, loaded by Node itself (`viteModuleRunner: false`, Node strips
 *   the TypeScript types). Vite's module runner turns every import into a getter, which costs
 *   more than some of the functions measured here, and src/ calls across modules in its hot
 *   loops (filtering → contract → format), so the runner would skew those numbers.
 * - "render": the React grid in jsdom. It needs JSX compiled, so it keeps the module runner;
 *   the cost of a render dwarfs the getters.
 */
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const root = fileURLToPath(new URL("..", import.meta.url));
const RENDER = "bench/render.bench.ts";

export default defineConfig({
  root,
  test: {
    // Lets heavy benchmarks collect garbage between samples (options.ts, FRESH).
    execArgv: ["--expose-gc"],
    // Each project sets its own `benchmark.include`: with `extends: true` a list set here would be
    // concatenated with the project's, and every file would run in both projects.
    projects: [
      {
        extends: true,
        test: {
          name: "core",
          environment: "node",
          benchmark: { include: ["bench/**/*.bench.ts"], exclude: ["**/node_modules/**", RENDER] },
          experimental: { viteModuleRunner: false },
        },
      },
      {
        extends: true,
        test: {
          name: "render",
          environment: "jsdom",
          setupFiles: ["bench/setup.ts"],
          // The module runner's export getters are in this project's numbers (see above); the
          // warning about them would fire on every sort benchmark, so it's off here.
          benchmark: { include: [RENDER], suppressExportGetterWarnings: true },
          // A 100k-row mount can take a while on a slow CI machine.
          testTimeout: 300_000,
          hookTimeout: 120_000,
        },
      },
    ],
  },
});
