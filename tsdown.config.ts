import { defineConfig } from "tsdown";

export default defineConfig({
  entry: {
    index: "src/index.ts",
    "datagrid/contract": "src/datagrid/contract.ts",
    "icons/index": "src/icons/index.ts",
  },
  format: "esm",
  platform: "neutral",
  target: "es2022",
  // One output file per source module, so bundlers drop whatever an app doesn't import.
  unbundle: true,
  dts: true,
  sourcemap: true,
  clean: true,
  outputOptions: {
    // Every component module is a client boundary for React Server Components; plain
    // utilities (defineColumns, the zod contract) stay importable on the server.
    banner: (chunk) =>
      chunk.facadeModuleId?.endsWith(".tsx") ? '"use client";' : "",
  },
  // Plain CSS entry points, copied as is. styles.css is compiled by `pnpm build:css`.
  copy: [
    { from: "src/styles/tailwind.css", to: "dist" },
    { from: "src/styles/theme.css", to: "dist" },
  ],
});
