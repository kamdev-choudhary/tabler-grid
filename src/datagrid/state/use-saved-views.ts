/**
 * Named grid views saved in this browser (localStorage), per grid `stateKey`. Storage can be
 * unavailable (private mode, blocked site data): the grid then works without saved views.
 */
import { useCallback, useState } from "react";
import type { GridSavedView, GridState } from "../types/grid.ts";

const storageKey = (stateKey: string) => `cabgrade.grid.${stateKey}.views`;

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

export function useSavedViews(stateKey: string | undefined) {
  const [views, setViews] = useState<GridSavedView[]>(() =>
    stateKey ? load(stateKey) : [],
  );

  const save = useCallback(
    (name: string, state: Partial<GridState>) => {
      if (!stateKey) return;
      setViews((current) => {
        // Saving under an existing name replaces that view.
        const next = [
          ...current.filter(
            (v) => v.name.toLocaleLowerCase() !== name.toLocaleLowerCase(),
          ),
          {
            id: crypto.randomUUID(),
            name,
            state,
            createdAt: new Date().toISOString(),
          },
        ];
        store(stateKey, next);
        return next;
      });
    },
    [stateKey],
  );

  const remove = useCallback(
    (id: string) => {
      if (!stateKey) return;
      setViews((current) => {
        const next = current.filter((v) => v.id !== id);
        store(stateKey, next);
        return next;
      });
    },
    [stateKey],
  );

  return { views, save, remove };
}
