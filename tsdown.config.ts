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
  // Plain CSS entry points, copied as is. styles.css is compiled by `pnpm build:css`.
  copy: [
    { from: "src/styles/tailwind.css", to: "dist" },
    { from: "src/styles/theme.css", to: "dist" },
    { from: "src/styles/variants.css", to: "dist" },
  ],
});
