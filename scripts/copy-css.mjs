import { copyFileSync } from "node:fs";

for (const file of ["styles.css", "theme.css", "shadcn.css"]) {
  copyFileSync(new URL(`../src/styles/${file}`, import.meta.url), new URL(`../dist/${file}`, import.meta.url));
}
