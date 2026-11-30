/**
 * Shiki transformers shared by Markdown code fences and the <Code> component.
 *
 * - `codeFrame` wraps each block in a <figure> with a header that shows the file name from the
 *   fence's `title="…"` meta (or the language) and a copy button. The button is wired up by
 *   the script in Docs.astro.
 * - `contrastFix` swaps the few GitHub theme colours that fall under 4.5:1 on our code
 *   background for darker (light theme) or lighter (dark theme) shades of the same hue.
 */

const LANGUAGE_NAMES = /** @type {Record<string, string>} */ ({
  ts: "TypeScript",
  tsx: "TSX",
  js: "JavaScript",
  jsx: "JSX",
  sh: "Terminal",
  bash: "Terminal",
  shell: "Terminal",
  css: "CSS",
  json: "JSON",
  html: "HTML",
  sql: "SQL",
  md: "Markdown",
  mdx: "MDX",
});

/** @param {string | undefined} raw */
function titleFromMeta(raw) {
  if (!raw) return undefined;
  const match = raw.match(/title=(?:"([^"]*)"|'([^']*)'|(\S+))/);
  return match ? (match[1] ?? match[2] ?? match[3]) : undefined;
}

/** @returns {any} A Shiki transformer. */
export function codeFrame() {
  return {
    name: "tablergrid:code-frame",
    root(/** @type {any} */ root) {
      const pre = root.children.find((/** @type {any} */ n) => n.type === "element" && n.tagName === "pre");
      if (!pre) return;
      const title = titleFromMeta(this.options.meta?.__raw);
      const lang = String(this.options.lang ?? "");
      const label = title ?? LANGUAGE_NAMES[lang] ?? (lang && lang !== "plaintext" && lang !== "text" ? lang : "");

      const header = {
        type: "element",
        tagName: title ? "figcaption" : "div",
        properties: { className: ["code-head"], "data-pagefind-ignore": "" },
        children: [
          {
            type: "element",
            tagName: "span",
            properties: { className: title ? ["code-title"] : ["code-lang"] },
            children: [{ type: "text", value: label }],
          },
          {
            type: "element",
            tagName: "button",
            properties: {
              type: "button",
              className: ["code-copy"],
              "aria-label": title ? `Copy ${title}` : "Copy code",
              "data-copy-code": "",
              hidden: true,
            },
            children: [{ type: "text", value: "Copy" }],
          },
        ],
      };
      const figure = {
        type: "element",
        tagName: "figure",
        properties: { className: ["code-block"], ...(title ? { "data-title": title } : {}) },
        children: [header, pre],
      };
      root.children = root.children.map((/** @type {any} */ n) => (n === pre ? figure : n));
    },
  };
}

const LIGHT = /** @type {Record<string, string>} */ ({
  "#6A737D": "#57606A", // comments
  "#D73A49": "#C5303E", // keywords
  "#E36209": "#B35009", // parameters
  "#22863A": "#1A7F37", // tags
});
const DARK = /** @type {Record<string, string>} */ ({
  "#768390": "#8B98A6", // comments
});

/** @param {string} style */
function fixStyle(style) {
  return style
    .replace(/--shiki-light:(#[0-9a-fA-F]{6})/g, (m, hex) => {
      const to = LIGHT[hex.toUpperCase()];
      return to ? `--shiki-light:${to}` : m;
    })
    .replace(/--shiki-dark:(#[0-9a-fA-F]{6})/g, (m, hex) => {
      const to = DARK[hex.toUpperCase()];
      return to ? `--shiki-dark:${to}` : m;
    });
}

/** @returns {any} A Shiki transformer. */
export function contrastFix() {
  return {
    name: "tablergrid:contrast-fix",
    span(/** @type {any} */ node) {
      const style = node.properties?.style;
      if (typeof style === "string") node.properties.style = fixStyle(style);
    },
  };
}
