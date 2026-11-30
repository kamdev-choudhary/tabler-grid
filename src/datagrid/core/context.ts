/** Shares one grid's table, state and data with its toolbar, header, body and footer. */
import { createContext, useContext } from "react";
import type { GridContextValue } from "./use-data-grid.ts";

export const GridContext = createContext<GridContextValue | null>(null);

export function useGrid(): GridContextValue {
  const value = useContext(GridContext);
  if (!value)
    throw new Error("Grid components must be used inside <DataGrid>.");
  return value;
}

/** UI actions that cross components (the column menu opens the toolbar's filter panel). */
export type GridUi = {
  /** Opens the filter panel, adding a condition for `field` when given. */
  openFilters: (field?: string) => void;
};

export const GridUiContext = createContext<GridUi>({ openFilters: () => {} });

export const useGridUi = () => useContext(GridUiContext);
