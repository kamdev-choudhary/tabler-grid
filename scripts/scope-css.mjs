/**
 * Scopes the precompiled stylesheet (dist/styles.css) to the grid, so it can sit next to any
 * other CSS on a page:
 *
 * - every utility only matches inside `[data-tablergrid]` (the grid and its popups carry it);
 * - Tailwind's theme variables are set on the grid, not on :root;
 * - keyframes are renamed `tablergrid-*`, so they can't collide with the page's own.
 *
 * `:where()` adds no specificity, so the grid's styles stay as easy to override as before.
 * Usage: node scripts/scope-css.mjs <in.css> <out.css>
 */
import { readFileSync, writeFileSync } from "node:fs";
import { transform } from "lightningcss";
import postcss from "postcss";

const [input, output] = process.argv.slice(2);
const SCOPE = ":where([data-tablergrid], [data-tablergrid] *)";
const ROOT = ":where([data-tablergrid])";

/** `.a\:b:hover > x` → `.a\:b:where(...):hover > x`: right after the leading class. */
const LEADING_CLASS = /^\.(?:\\.|[^\s.:#[\]>+~,()\\*&])+/;
function scopeSelector(selector) {
  const match = LEADING_CLASS.exec(selector);
  if (!match) return selector;
  return match[0] + SCOPE + selector.slice(match[0].length);
}

const inLayer = (node, name) => {
  for (let p = node.parent; p; p = p.parent)
    if (p.type === "atrule" && p.name === "layer" && p.params === name) return true;
  return false;
};
const insideRule = (node) => {
  for (let p = node.parent; p; p = p.parent) if (p.type === "rule") return true;
  return false;
};

const root = postcss.parse(readFileSync(input, "utf8"));

// Keyframes: rename, then rewrite every reference.
const keyframes = new Map();
root.walkAtRules("keyframes", (rule) => {
  const name = rule.params.trim();
  if (!keyframes.has(name)) keyframes.set(name, `tablergrid-${name}`);
  rule.params = keyframes.get(name);
});
const names = [...keyframes.keys()].sort((a, b) => b.length - a.length);
const nameRe = names.length
  ? new RegExp(`(^|[\\s,])(${names.map((n) => n.replace(/[-]/g, "\\-")).join("|")})(?=$|[\\s,;])`, "g")
  : null;

root.walkDecls((decl) => {
  if (nameRe && (decl.prop.startsWith("animation") || decl.prop.startsWith("--animate")))
    decl.value = decl.value.replace(nameRe, (_, before, name) => before + keyframes.get(name));
});

root.walkRules((rule) => {
  if (rule.parent?.type === "atrule" && rule.parent.name === "keyframes") return;
  // Theme variables live on the grid, not the page.
  if (inLayer(rule, "theme") && rule.selector.includes(":root")) {
    rule.selector = ROOT;
    return;
  }
  // Fallback for browsers without @property: Tailwind resets its own variables on everything.
  if (inLayer(rule, "properties") && rule.selector.includes("*")) {
    rule.selector = rule.selectors.map((s) => `${s.replace(/^\*/, "")}${SCOPE}`.replace(/^(::[\w-]+)(.*)$/, "$2$1")).join(", ");
    return;
  }
  if (inLayer(rule, "utilities") && !insideRule(rule)) rule.selectors = rule.selectors.map(scopeSelector);
});

const scoped = root.toString();
// Anything still global would leak onto the page.
for (const leak of [":root", ":host"]) if (scoped.includes(`${leak} {`) || scoped.includes(`${leak},`)) throw new Error(`${leak} left in ${input}`);

const { code } = transform({ filename: output, code: Buffer.from(scoped), minify: true });
writeFileSync(output, code);
