import mdx from "@astrojs/mdx";
import react from "@astrojs/react";
import sitemap from "@astrojs/sitemap";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "astro/config";
import { codeFrame, contrastFix } from "./src/shiki-transformers.mjs";

// Served from https://kamdev-choudhary.github.io/tablergrid/
export default defineConfig({
  site: "https://kamdev-choudhary.github.io",
  base: "/tablergrid",
  trailingSlash: "ignore",
  integrations: [react(), mdx(), sitemap()],
  markdown: {
    shikiConfig: {
      themes: { light: "github-light", dark: "github-dark-dimmed" },
      defaultColor: false,
      transformers: [codeFrame(), contrastFix()],
    },
  },
  vite: {
    plugins: [tailwindcss()],
  },
});
