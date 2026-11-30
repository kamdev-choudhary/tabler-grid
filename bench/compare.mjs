#!/usr/bin/env node
/**
 * Compares benchmark results with a baseline and fails when something got slower.
 *
 *   node bench/compare.mjs                       compare bench/results/latest.json with bench/baseline.json
 *   node bench/compare.mjs --update              write bench/baseline.json from bench/results/latest.json
 *   node bench/compare.mjs --baseline other.json --latest run.json --threshold 0.3 --metric mean
 *
 * Inputs can be Vitest's JSON report (what `pnpm bench:ci` writes) or the compact format this
 * script writes with --update. Exits 1 when any benchmark's metric (default: mean latency) is
 * more than `threshold` (default 0.30, i.e. 30%) slower than the baseline. Prints a markdown
 * table of changes, and appends it to $GITHUB_STEP_SUMMARY when that is set.
 */
import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

const { values: args } = parseArgs({
  options: {
    baseline: { type: "string", default: join(root, "bench", "baseline.json") },
    latest: { type: "string", default: join(root, "bench", "results", "latest.json") },
    threshold: { type: "string", default: process.env.BENCH_THRESHOLD ?? "0.30" },
    metric: { type: "string", default: "mean" },
    update: { type: "boolean", default: false },
    help: { type: "boolean", short: "h", default: false },
  },
});

if (args.help) {
  console.log(readFileSync(fileURLToPath(import.meta.url), "utf8").split("*/")[0]);
  process.exit(0);
}

const METRICS = new Set(["mean", "p50", "p75", "p99", "min"]);
if (!METRICS.has(args.metric)) fail(`--metric must be one of ${[...METRICS].join(", ")}.`);
const threshold = Number(args.threshold);
if (!Number.isFinite(threshold) || threshold <= 0) fail("--threshold must be a positive number, such as 0.3.");

/**
 * Benchmark id → latency statistics in milliseconds. The id is the file (relative to the
 * repository), the describe/test names and the benchmark name, so it doesn't depend on where
 * the repository is checked out.
 */
function load(path) {
  if (!existsSync(path)) fail(`${relative(process.cwd(), path)} doesn't exist.`);
  const json = JSON.parse(readFileSync(path, "utf8"));
  if (json.format === "bench-compact-v1") return json.benchmarks;
  if (!Array.isArray(json.testResults)) fail(`${path} is neither a Vitest JSON report nor a baseline.`);
  const out = {};
  for (const file of json.testResults) {
    const name = file.name.includes("/bench/") ? `bench/${file.name.split("/bench/").pop()}` : relative(root, file.name);
    for (const test of file.assertionResults) {
      for (const benchmark of test.benchmarks ?? [])
        for (const task of benchmark.tasks) {
          if (task.fromStore) continue;
          const { latency } = task;
          out[[name, ...test.ancestorTitles, test.title, task.name].join(" > ")] = {
            mean: latency.mean,
            p50: latency.p50,
            p75: latency.p75,
            p99: latency.p99,
            min: latency.min,
            rme: latency.rme,
            samples: latency.samplesCount,
          };
        }
    }
  }
  if (Object.keys(out).length === 0) fail(`${path} has no benchmark results.`);
  return out;
}

const latest = load(args.latest);

if (args.update) {
  const compact = {
    format: "bench-compact-v1",
    createdAt: new Date().toISOString(),
    environment: {
      node: process.version,
      platform: `${process.platform}-${process.arch}`,
      ci: Boolean(process.env.CI),
    },
    benchmarks: Object.fromEntries(Object.entries(latest).sort(([a], [b]) => a.localeCompare(b))),
  };
  writeFileSync(args.baseline, `${JSON.stringify(compact, null, 2)}\n`);
  console.log(`Wrote ${Object.keys(latest).length} benchmarks to ${relative(process.cwd(), args.baseline)}.`);
  process.exit(0);
}

const baseline = load(args.baseline);

const fmtMs = (ms) =>
  ms >= 100 ? `${ms.toFixed(0)} ms` : ms >= 1 ? `${ms.toFixed(2)} ms` : ms >= 0.001 ? `${(ms * 1000).toFixed(2)} µs` : `${(ms * 1e6).toFixed(0)} ns`;
const fmtPct = (r) => `${r >= 0 ? "+" : ""}${(r * 100).toFixed(1)}%`;

const rows = [];
for (const id of new Set([...Object.keys(baseline), ...Object.keys(latest)])) {
  const before = baseline[id];
  const after = latest[id];
  if (!before) rows.push({ id, status: "new", after });
  else if (!after) rows.push({ id, status: "missing", before });
  else {
    const change = after[args.metric] / before[args.metric] - 1;
    const status = change > threshold ? "regression" : change < -threshold ? "faster" : "ok";
    rows.push({ id, status, before, after, change });
  }
}
// Nothing in common means the comparison checked nothing: a renamed suite, or the wrong file.
if (!rows.some((r) => r.change !== undefined))
  fail("no benchmark appears in both the baseline and the latest results. Update the baseline (--update).");

const ORDER = { regression: 0, missing: 1, faster: 2, new: 3, ok: 4 };
rows.sort((a, b) => ORDER[a.status] - ORDER[b.status] || (b.change ?? 0) - (a.change ?? 0));

const ICON = { regression: "🔴 slower", faster: "🟢 faster", ok: "ok", new: "new", missing: "missing" };
const escape = (s) => s.replaceAll("|", "\\|");
const lines = [
  `| Benchmark | Baseline ${args.metric} | Latest ${args.metric} | Change | ±rme | Status |`,
  "| --- | ---: | ---: | ---: | ---: | --- |",
  ...rows.map((r) =>
    [
      escape(r.id),
      r.before ? fmtMs(r.before[args.metric]) : "–",
      r.after ? fmtMs(r.after[args.metric]) : "–",
      r.change === undefined ? "–" : fmtPct(r.change),
      r.after ? `${r.after.rme.toFixed(1)}%` : "–",
      ICON[r.status],
    ].join(" | "),
  ).map((line) => `| ${line} |`),
];

const count = (status) => rows.filter((r) => r.status === status).length;
const regressions = count("regression");
const summary =
  regressions > 0
    ? `**${regressions} benchmark(s) more than ${(threshold * 100).toFixed(0)}% slower** than the baseline (${args.metric} latency).`
    : `No benchmark is more than ${(threshold * 100).toFixed(0)}% slower than the baseline (${args.metric} latency).`;
const notes = [
  count("faster") && `${count("faster")} got more than ${(threshold * 100).toFixed(0)}% faster: consider updating the baseline.`,
  count("new") && `${count("new")} new (not in the baseline).`,
  count("missing") && `${count("missing")} in the baseline but not in this run (renamed or removed?).`,
].filter(Boolean);

const report = [`### Benchmarks`, "", summary, ...notes.map((n) => `- ${n}`), "", ...lines, ""].join("\n");
console.log(report);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${report}\n`);

process.exit(regressions > 0 ? 1 : 0);

function fail(message) {
  console.error(`compare: ${message}`);
  process.exit(2);
}
