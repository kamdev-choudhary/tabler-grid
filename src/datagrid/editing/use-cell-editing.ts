/**
 * Inline editing: which cell is open, values being saved (shown straight away), and errors.
 * The app saves in `onCellEdit`; throwing there reverts the cell and shows the message.
 */
import { useCallback, useState } from "react";
import type { GridColumn } from "../types/column.ts";
import type { GridCellEdit } from "../types/grid.ts";

const EMPTY_OVERRIDES: ReadonlyMap<string, { value: unknown }> = new Map();

const cellKey = (rowId: string, field: string) => `${rowId}\u0000${field}`;

export type CellEditingApi = {
  editing: { rowId: string; field: string } | null;
  start: (rowId: string, field: string) => void;
  cancel: () => void;
  /** Returns an error message when validation fails (the editor stays open). */
  commit: <T>(
    rowId: string,
    row: T,
    column: GridColumn<T>,
    value: unknown,
    previous: unknown,
  ) => string | null;
  /** A value saved but not yet back from the app's data. */
  override: (rowId: string, field: string) => { value: unknown } | undefined;
  isSaving: (rowId: string, field: string) => boolean;
  error: (rowId: string, field: string) => string | undefined;
};

export function useCellEditing(options: {
  // oxlint-disable-next-line typescript/no-explicit-any -- the grid's row type is erased
  onCellEdit?: (edit: GridCellEdit<any>) => void | Promise<void>;
  /** When the rows change, saved values have arrived: drop the overrides. */
  rows: unknown;
  /** Shown when a save fails without an Error message. */
  saveFailed: string;
}): CellEditingApi {
  const { onCellEdit, rows, saveFailed } = options;
  const [editing, setEditing] = useState<CellEditingApi["editing"]>(null);
  // Saved values belong to the rows they were made on; new rows from the app replace them.
  const [overrideState, setOverrideState] = useState(() => ({
    rows,
    map: new Map<string, { value: unknown }>(),
  }));
  const overrides =
    overrideState.rows === rows ? overrideState.map : EMPTY_OVERRIDES;
  const setOverrides = useCallback(
    (
      update: (
        map: Map<string, { value: unknown }>,
      ) => Map<string, { value: unknown }>,
    ) =>
      setOverrideState((current) => ({
        rows,
        map: update(current.rows === rows ? current.map : new Map()),
      })),
    [rows],
  );
  const [saving, setSaving] = useState(() => new Set<string>());
  const [errors, setErrors] = useState(() => new Map<string, string>());

  const start = useCallback((rowId: string, field: string) => {
    setEditing({ rowId, field });
    setErrors((current) => {
      const next = new Map(current);
      next.delete(cellKey(rowId, field));
      return next;
    });
  }, []);
  const cancel = useCallback(() => setEditing(null), []);

  const commit = useCallback(
    <T>(
      rowId: string,
      row: T,
      column: GridColumn<T>,
      value: unknown,
      previous: unknown,
    ): string | null => {
      const problem = column.validate?.(value, row);
      if (problem) return problem;
      setEditing(null);
      if (Object.is(value, previous) || !onCellEdit) return null;

      const key = cellKey(rowId, column.field);
      setOverrides((m) => new Map(m).set(key, { value }));
      setSaving((s) => new Set(s).add(key));
      void (async () => {
        try {
          await onCellEdit({ row, field: column.field, value, previous });
        } catch (error) {
          setOverrides((m) => {
            const next = new Map(m);
            next.delete(key);
            return next;
          });
          setErrors((m) =>
            new Map(m).set(
              key,
              error instanceof Error
                ? error.message
                : saveFailed,
            ),
          );
        } finally {
          setSaving((s) => {
            const next = new Set(s);
            next.delete(key);
            return next;
          });
        }
      })();
      return null;
    },
    [onCellEdit, setOverrides, saveFailed],
  );

  return {
    editing,
    start,
    cancel,
    commit,
    override: (rowId, field) => overrides.get(cellKey(rowId, field)),
    isSaving: (rowId, field) => saving.has(cellKey(rowId, field)),
    error: (rowId, field) => errors.get(cellKey(rowId, field)),
  };
}
