export const REPO = "https://github.com/kamdev-choudhary/tablergrid";
export const NPM = "https://www.npmjs.com/package/tablergrid";

/** A site path under the deploy base: url("docs/columns") → "/tablergrid/docs/columns". */
export function url(path = ""): string {
  const base = import.meta.env.BASE_URL.replace(/\/$/, "");
  return `${base}/${path.replace(/^\//, "")}`;
}

/** The docs route of an entry; the introduction is /docs itself. */
export const docHref = (id: string) => url(id === "introduction" ? "docs" : `docs/${id}`);
