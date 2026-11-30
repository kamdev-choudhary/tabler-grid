/**
 * Named grid views saved in this browser (localStorage), per grid `stateKey`. Storage can be
 * unavailable (private mode, blocked site data): the grid then works without saved views.
 *
 * Read after the first render (the server has no storage, so hydration sees no views either),
 * and again when `stateKey` changes: views always belong to the current key.
 */
import { useCallback, useState } from "react";
import type { GridSavedView, GridState } from "../types/grid.ts";
import { useIsomorphicLayoutEffect } from "./use-grid-state.ts";

const storageKey = (stateKey: string) => `tablergrid.${stateKey}.views`;

function load(stateKey: string): GridSavedView[] {
  try {
    const raw = window.localStorage.getItem(storageKey(stateKey));
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? (parsed as GridSavedView[]) : [];
  } catch {
    return [];
  }
}

function store(stateKey: string, views: GridSavedView[]) {
  try {
    window.localStorage.setItem(storageKey(stateKey), JSON.stringify(views));
  } catch {
    // Storage blocked or full: the view still applies for this visit.
  }
}

/** crypto.randomUUID only exists in secure contexts (https, localhost). */
export function newViewId(): string {
  try {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function")
      return crypto.randomUUID();
  } catch {
    // Fall through.
  }
  return `view-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

type ViewsState = { key: string | undefined; loaded: boolean; views: GridSavedView[] };

const NO_VIEWS: GridSavedView[] = [];

export function useSavedViews(stateKey: string | undefined) {
  const [state, setState] = useState<ViewsState>({
    key: stateKey,
    loaded: false,
    views: NO_VIEWS,
  });

  useIsomorphicLayoutEffect(() => {
    if (state.key === stateKey && (state.loaded || !stateKey)) return;
    setState({ key: stateKey, loaded: true, views: stateKey ? load(stateKey) : NO_VIEWS });
  }, [stateKey, state]);

  // Views of another key (before the effect above caught up) are never shown or written.
  const views = state.key === stateKey ? state.views : NO_VIEWS;

  const update = useCallback(
    (change: (views: GridSavedView[]) => GridSavedView[]) => {
      if (!stateKey) return;
      setState((current) => {
        const base =
          current.key === stateKey && current.loaded ? current.views : load(stateKey);
        const next = change(base);
        store(stateKey, next);
        return { key: stateKey, loaded: true, views: next };
      });
    },
    [stateKey],
  );

  const save = useCallback(
    (name: string, state: Partial<GridState>) => {
      // Created outside the updater, which React may call twice.
      const view: GridSavedView = {
        id: newViewId(),
        name,
        state,
        createdAt: new Date().toISOString(),
      };
      // Saving under an existing name replaces that view.
      update((current) => [
        ...current.filter((v) => v.name.toLocaleLowerCase() !== name.toLocaleLowerCase()),
        view,
      ]);
    },
    [update],
  );

  const remove = useCallback(
    (id: string) => update((current) => current.filter((v) => v.id !== id)),
    [update],
  );

  return { views, save, remove };
}
