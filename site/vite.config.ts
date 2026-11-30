import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// Served from https://kamdev-choudhary.github.io/tablergrid/
export default defineConfig({
  base: "/tablergrid/",
  plugins: [react(), tailwindcss()],
});
