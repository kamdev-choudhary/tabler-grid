/**
 * Builds the package into a temporary folder and replaces dist/ only when every step
 * succeeded, so a failed build (or one run mid-edit) never leaves dist/ half empty for
 * the docs site or anything else that reads it.
 */
import { execFileSync } from "node:child_process";
import { existsSync, renameSync, rmSync } from "node:fs";
import { join } from "node:path";

const root = new URL("..", import.meta.url).pathname;
const temp = join(root, ".build");
const dist = join(root, "dist");
const bin = (name) => join(root, "node_modules", ".bin", name);
const run = (cmd, args, env = {}) =>
  execFileSync(cmd, args, { cwd: root, stdio: "inherit", env: { ...process.env, ...env } });

rmSync(temp, { recursive: true, force: true });
try {
  run(bin("tsdown"), [], { TABLERGRID_OUT_DIR: ".build" });
  run(bin("tailwindcss"), ["-i", "src/styles/standalone.css", "-o", join(temp, "styles.raw.css")]);
  run(process.execPath, ["scripts/scope-css.mjs", join(temp, "styles.raw.css"), join(temp, "styles.css")]);
  rmSync(join(temp, "styles.raw.css"));
  for (const file of ["index.js", "styles.css", "tailwind.css", "theme.css"])
    if (!existsSync(join(temp, file))) throw new Error(`build output is missing ${file}`);
} catch (error) {
  rmSync(temp, { recursive: true, force: true });
  console.error("\nBuild failed; dist/ was left as it was.");
  process.exit(typeof error?.status === "number" ? error.status : 1);
}
rmSync(dist, { recursive: true, force: true });
renameSync(temp, dist);
