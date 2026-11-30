/**
 * Grid state in the address bar: `?<stateKey>=<json>` holding only what differs from the
 * defaults. Written with history.replaceState (keeping the router's history.state), so changing
 * a filter doesn't add a Back-button entry or re-render the app's router.
 */
import type { GridState } from "../types/grid.ts";

export function readUrlState(key: string): unknown {
  if (typeof window === "undefined") return undefined;
  const raw = new URLSearchParams(window.location.search).get(key);
  if (!raw) return undefined;
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return undefined;
  }
}

export function writeUrlState(key: string, diff: Partial<GridState>) {
  if (typeof window === "undefined") return;
  const url = new URL(window.location.href);
  if (Object.keys(diff).length === 0) url.searchParams.delete(key);
  else url.searchParams.set(key, JSON.stringify(diff));
  if (url.href !== window.location.href)
    window.history.replaceState(window.history.state, "", url);
}
