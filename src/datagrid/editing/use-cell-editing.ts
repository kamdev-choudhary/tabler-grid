/**
 * Inline editing: which cell is open, values being saved (shown straight away), and errors.
 * The app saves in `onCellEdit`; throwing there reverts the cell and shows the message.
 *
 * Each save of a cell gets a sequence number: only the cell's latest save may change what the
 * cell shows (its value, "saving", its error), so a slow earlier save that settles late never
 * clobbers a later one. A saved value stays on screen until the app's rows show it (or, once
 * the save succeeded, show any new value for the cell), however often `rows` changes identity
 * in between.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { getCellValue } from "../core/format.ts";
import type { GridColumn } from "../types/column.ts";
import type { GridCellEdit } from "../types/grid.ts";

const cellKey = (rowId: string, field: string) => `${rowId}\u0000${field}`;

type Override = {
  value: unknown;
  rowId: string;
  field: string;
  /** The row's own value when the save started. */
  base: unknown;
  seq: number;
  /** The save succeeded. */
  saved: boolean;
};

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

/** Same cell value (dates by time). */
function sameValue(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (a instanceof Date && b instanceof Date) return a.getTime() === b.getTime();
  return (a === null || a === undefined) && (b === null || b === undefined);
}

function without<V>(map: ReadonlyMap<string, V>, key: string): ReadonlyMap<string, V> {
  if (!map.has(key)) return map;
  const next = new Map(map);
  next.delete(key);
  return next;
}

const NONE = new Map<string, never>();

export function useCellEditing(options: {
  // oxlint-disable-next-line typescript/no-explicit-any -- the grid's row type is erased
  onCellEdit?: (edit: GridCellEdit<any>) => void | Promise<void>;
  /** The rows on screen: a saved value is dropped once its row shows it. */
  rows: readonly unknown[];
  // oxlint-disable-next-line typescript/no-explicit-any -- the grid's row type is erased
  getRowId: (row: any) => string;
  // oxlint-disable-next-line typescript/no-explicit-any -- the grid's row type is erased
  columns: readonly GridColumn<any>[];
  /** Shown when a save fails without an Error message. */
  saveFailed: string;
}): CellEditingApi {
  const { onCellEdit, rows, saveFailed } = options;
  const [editing, setEditing] = useState<CellEditingApi["editing"]>(null);
  const [overrides, setOverrides] = useState<ReadonlyMap<string, Override>>(NONE);
  /** Cell → sequence number of the save in flight. */
  const [saving, setSaving] = useState<ReadonlyMap<string, number>>(NONE);
  const [errors, setErrors] = useState<ReadonlyMap<string, string>>(NONE);
  /** Cell → its latest save's sequence number. */
  const latestSeq = useRef(new Map<string, number>());

  const latest = useRef(options);
  useEffect(() => {
    latest.current = options;
  });

  // The app's rows changed (or a save settled): drop the values its rows now show.
  useEffect(() => {
    if (overrides.size === 0) return;
    const { getRowId, columns } = latest.current;
    const byField = new Map(columns.map((c) => [c.field, c]));
    const byId = new Map(rows.map((row) => [getRowId(row), row]));
    setOverrides((map) => {
      let next = map;
      for (const [key, entry] of map) {
        const row = byId.get(entry.rowId);
        const column = byField.get(entry.field);
        // Rows not on screen (filtered out, another page) keep their value until they're back.
        if (row === undefined || !column) continue;
        const now = getCellValue(column, row);
        const arrived =
          sameValue(now, entry.value) || (entry.saved && !sameValue(now, entry.base));
        if (arrived) next = without(next, key);
      }
      return next;
    });
  }, [rows, overrides]);

  const start = useCallback((rowId: string, field: string) => {
    setEditing({ rowId, field });
    setErrors((current) => without(current, cellKey(rowId, field)));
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
      const seq = (latestSeq.current.get(key) ?? 0) + 1;
      latestSeq.current.set(key, seq);
      const isLatest = () => latestSeq.current.get(key) === seq;
      const entry: Override = {
        value,
        rowId,
        field: column.field,
        base: getCellValue(column, row),
        seq,
        saved: false,
      };
      setOverrides((m) => new Map(m).set(key, entry));
      setSaving((s) => new Map(s).set(key, seq));
      setErrors((m) => without(m, key));
      void (async () => {
        try {
          await onCellEdit({ row, field: column.field, value, previous });
          setOverrides((m) =>
            m.get(key)?.seq === seq ? new Map(m).set(key, { ...entry, saved: true }) : m,
          );
        } catch (error) {
          // A later save of this cell decides what it shows.
          if (!isLatest()) return;
          setOverrides((m) => (m.get(key)?.seq === seq ? without(m, key) : m));
          setErrors((m) =>
            new Map(m).set(key, error instanceof Error ? error.message : saveFailed),
          );
        } finally {
          setSaving((s) => (s.get(key) === seq ? without(s, key) : s));
        }
      })();
      return null;
    },
    [onCellEdit, saveFailed],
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
