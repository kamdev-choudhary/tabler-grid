# Benchmarks

Performance benchmarks for the grid's hot paths, run with Vitest's benchmark mode
(`vitest bench`, Vitest 5: benchmarks are written inside `test()` with the `bench` fixture and
run by tinybench).

| File | What it measures |
| --- | --- |
| `filtering.bench.ts` | `filterRows` (single filter, AND of 3, OR of 3, search only, filter + search) at 10k and 100k rows; `matchesFilterModel` per row |
| `sorting.bench.ts` | TanStack's sorted row model with the grid's column defs (`buildColumnDefs`), one column per type and a 2-column multi-sort, at 10k and 100k; building the core row model; each type's comparator alone over 100k values with `Array.prototype.sort` |
| `state.bench.ts` | `mergeGridState` (a saved view parsed from JSON) and `diffGridState`, with 7 and 60 columns |
| `request.bench.ts` | `encodeGridRequest`, `gridRequestSchema.parse` and the round trip through a query string |
| `drizzle.bench.ts` | `gridQuery` with 5 filters, search and 2 sorts on a pg-core table (no database), and rendering it to SQL |
| `export.bench.ts` | `csvField` over 100k cells; `exportCsv` for 10k and 100k rows with the download stubbed out |
| `render.bench.ts` | Mounting `<DataGrid>` with 10k client rows (pages and infinite), and the re-render after a sort change (jsdom) |

Data comes from `data.ts`: a seeded generator (same rows on every machine) with text, number,
date (`YYYY-MM-DD`), select and boolean columns, about 10% empty cells each.

## Running

```sh
pnpm bench                       # everything, readable tables (about 4 minutes)
pnpm bench filtering             # one file (filters by file name)
pnpm bench -t "filterRows 100k"  # by test name
```

Each table shows ops/s (`hz`) and latency in ms (`min`, `max`, `mean`, percentiles) with the
relative margin of error (`rme`). Names ending in `x1000` / `x100` / `x10k` run the operation
that many times per sample (single calls of a few microseconds are mostly timer noise); divide
by that number for one call.

Close other heavy programs while benchmarking: a busy machine shows up as a regression.

### Two projects

`vitest.config.ts` has two projects:

- **core** (node): pure functions. It runs with `experimental.viteModuleRunner: false`, so Node
  loads `src/` itself (Node strips the TypeScript types). Vite's module runner turns every
  import into a getter call, and `src/` calls across modules inside its hottest loops
  (filtering → contract → format, the sort comparators → `toDate`), so with the runner the
  numbers would partly measure Vitest. Consequence: files in this project can only import
  `.ts` files with erasable TypeScript (no enums, no JSX); that's why `request.bench.ts` takes
  `encodeGridRequest` from `src/contract.ts` rather than `src/index.ts`, which also pulls in the
  React components.
- **render** (jsdom): `render.bench.ts` only. It needs JSX compiled, so it keeps the module
  runner (its getter overhead is included, and small next to a React render). Size stubs for
  jsdom are in `setup.ts` (a copy of the relevant part of `test/setup.ts`).

Benchmarks import from relative paths (`../src/...`), never the package name.

## Comparing with a baseline

```sh
pnpm bench:ci              # writes bench/results/latest.json (Vitest's JSON report)
node bench/compare.mjs     # compares it with bench/baseline.json
```

`compare.mjs` prints a markdown table (also appended to `$GITHUB_STEP_SUMMARY` on GitHub
Actions) and exits 1 when any benchmark's **mean** latency is more than **30%** slower than the
baseline. Options:

| Option | Default | |
| --- | --- | --- |
| `--threshold 0.3` | `0.30` (or `$BENCH_THRESHOLD`) | Allowed slowdown before failing |
| `--metric mean` | `mean` | `mean`, `p50`, `p75`, `p99` or `min` (the median is steadier on noisy machines) |
| `--baseline <file>` | `bench/baseline.json` | |
| `--latest <file>` | `bench/results/latest.json` | |
| `--update` | | Write the baseline from the latest results instead of comparing |

Benchmarks that are new or missing are listed but don't fail the check; ones more than 30%
faster are flagged as a hint to update the baseline. `bench/results/` is git-ignored.

### Updating the baseline

After a deliberate change in performance (a fix, or a slowdown you accept), on the same kind of
machine the baseline came from:

```sh
pnpm bench:ci && node bench/compare.mjs --update
git add bench/baseline.json
```

The committed `baseline.json` is compact (one entry per benchmark: mean, p50, p75, p99, min,
rme, samples, plus the Node version and platform it was made on), so diffs stay readable.

## CI: compare against a baseline made on CI

Absolute timings depend on the machine. The committed `baseline.json` was made on a developer
laptop (Apple Silicon), and a shared CI runner is typically 2–4× slower and noisier, so
comparing a CI run with it would fail on every benchmark. CI has to compare against results
produced **on CI, on the same runner type**. Two workable setups:

1. **Artifact from main (recommended).** Every push to `main` runs the benchmarks and uploads
   `bench/results/latest.json` as an artifact. A pull request runs the benchmarks too, downloads
   the newest artifact from `main`, and compares with `--baseline` pointing at it. The baseline
   follows `main` automatically; nothing to commit. If no artifact exists yet (first run, or
   expired), the job skips the comparison.
2. **Regenerate on main in the same job.** The pull request job checks out the base commit,
   runs the benchmarks there, then checks out the PR and runs them again, and compares the two.
   Both runs share one machine, which removes runner-to-runner variance, at the cost of running
   the suite twice (about 8 minutes).

Either way, shared runners still vary between runs by 10–20% on some benchmarks; 30% leaves
headroom for that. If a benchmark keeps flapping, compare on `--metric p50`, or raise the
threshold for CI with `BENCH_THRESHOLD`. Treat a failure as "look at this", not as proof: rerun
the job before digging in.

The committed `baseline.json` remains useful locally: run `pnpm bench:ci && node
bench/compare.mjs` on the same laptop before and after a change.

### Recommended job (GitHub Actions, option 1)

Not added to `.github/workflows/`; this is the job I'd use:

```yaml
name: Benchmarks

on:
  push:
    branches: [main]
  pull_request:

permissions:
  contents: read
  actions: read # download artifacts from other runs

concurrency:
  group: bench-${{ github.ref }}
  cancel-in-progress: true

jobs:
  bench:
    runs-on: ubuntu-24.04 # pin the runner image: baselines only compare on the same type
    timeout-minutes: 20
    steps:
      - uses: actions/checkout@v4

      - uses: pnpm/action-setup@v4

      - uses: actions/setup-node@v4
        with:
          node-version: 24 # the core project relies on Node's built-in TypeScript stripping
          cache: pnpm

      - run: pnpm install --frozen-lockfile

      - name: Run benchmarks
        run: pnpm bench:ci

      # main: keep the results as the baseline for pull requests.
      - name: Upload baseline
        if: github.event_name == 'push'
        uses: actions/upload-artifact@v4
        with:
          name: bench-baseline
          path: bench/results/latest.json
          retention-days: 90

      # Pull requests: compare with the newest baseline from main.
      - name: Download baseline from main
        if: github.event_name == 'pull_request'
        id: baseline
        continue-on-error: true # no baseline yet: skip the comparison
        uses: dawidd6/action-download-artifact@v6
        with:
          workflow: ${{ github.workflow }}
          branch: main
          event: push
          name: bench-baseline
          path: bench/ci-baseline

      - name: Compare with main
        if: github.event_name == 'pull_request' && steps.baseline.outcome == 'success'
        run: node bench/compare.mjs --baseline bench/ci-baseline/latest.json

      - name: Keep this run's results
        if: always() && github.event_name == 'pull_request'
        uses: actions/upload-artifact@v4
        with:
          name: bench-results-pr-${{ github.event.pull_request.number }}
          path: bench/results/latest.json
          retention-days: 14
```

To make the check advisory rather than blocking at first, add `continue-on-error: true` to the
"Compare with main" step; the table still lands in the job summary.
