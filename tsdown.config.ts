import { defineConfig } from "tsdown";

// `pnpm build` writes to a temporary folder and swaps it in only when everything succeeded
// (scripts/build.mjs), so a failed build never leaves dist/ empty. `pnpm dev` writes to dist/.
const outDir = process.env.TABLERGRID_OUT_DIR ?? "dist";

export default defineConfig({
  entry: {
    index: "src/index.ts",
    contract: "src/contract.ts",
    zod: "src/zod.ts",
    drizzle: "src/drizzle.ts",
    "react-query": "src/react-query.ts",
    "icons/index": "src/icons/index.ts",
  },
  format: "esm",
  platform: "neutral",
  target: "es2022",
  // One output file per source module, so bundlers drop whatever an app doesn't import.
  unbundle: true,
  dts: true,
  sourcemap: true,
  outDir,
  clean: true,
  // Keep constants as named imports: inlining them across modules leaves empty
  // `import "./x.js"` statements behind.
  inputOptions: { optimization: { inlineConst: false } },
  outputOptions: {
    // Every component module is a client boundary for React Server Components; plain
    // utilities (defineColumns, the zod contract) stay importable on the server.
    banner: (chunk) =>
      chunk.facadeModuleId?.endsWith(".tsx") ? '"use client";' : "",
  },
  // Plain CSS entry points, copied as is. styles.css is compiled by scripts/build.mjs.
  copy: [
    { from: "src/styles/tailwind.css", to: outDir },
    { from: "src/styles/theme.css", to: outDir },
  ],
});
