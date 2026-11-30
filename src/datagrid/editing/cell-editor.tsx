import { toDayKey } from "../contract.ts";
import { cn } from "../../cn.ts";
import { useRef, useState, type KeyboardEvent, type SyntheticEvent } from "react";
import { useGrid } from "../core/context.ts";
import type { AnyRow } from "../core/features.ts";
import { columnType, headerName } from "../core/format.ts";
import type { GridColumn } from "../types/column.ts";
import { GridCheckbox } from "../components/body/grid-checkbox.tsx";
import { useGridNav } from "../components/body/grid-nav.ts";

const inputClass =
  "h-full w-full min-w-0 rounded-md border border-ring bg-card px-2 text-sm outline-none ring-3 ring-ring/25";

const stop = (e: SyntheticEvent) => e.stopPropagation();

/**
 * In-cell editor for one value, by column type. Enter saves, Tab saves and moves to the next
 * cell (Shift+Tab the previous), Escape cancels; leaving the cell saves. Keyboard focus goes back
 * to the cell afterwards. A validation message keeps the editor open. Nothing is saved when the
 * value didn't change.
 */
export function CellEditor({
  rowId,
  row,
  column,
  value,
}: {
  rowId: string;
  row: AnyRow;
  column: GridColumn<AnyRow>;
  value: unknown;
}) {
  const { editing, text } = useGrid();
  const nav = useGridNav();
  const type = columnType(column);
  const [initial] = useState(() => toDraft(type, value));
  const [draft, setDraft] = useState(initial);
  const [problem, setProblem] = useState<string | null>(null);
  // Set once the editor has saved or cancelled: the blur that follows (the input leaving the
  // page) must not save again, or save what Escape threw away.
  const closed = useRef(false);
  // A <select> changed with the arrow keys is still being chosen; with the pointer it's chosen.
  const keyboard = useRef(false);
  const wrapper = useRef<HTMLDivElement>(null);

  /** Hands keyboard focus back to the grid: this cell, or `offset` columns along. */
  const returnFocus = (offset = 0) => {
    const cell = wrapper.current?.closest<HTMLElement>("[data-row][data-col]");
    if (!cell || !nav) return;
    nav.focusCell(Number(cell.dataset.row), Number(cell.dataset.col) + offset);
  };

  /** True when the editor closed (saved, or nothing to save). */
  const save = (next = draft) => {
    if (closed.current) return true;
    // Compare as the editor sees values ("2026-11-19", not a Date): unchanged isn't an edit.
    if (next === initial) {
      closed.current = true;
      editing.cancel();
      return true;
    }
    const message = editing.commit(
      rowId,
      row,
      column,
      fromDraft(type, next),
      value,
    );
    setProblem(message);
    if (message === null) closed.current = true;
    return message === null;
  };

  const cancel = () => {
    closed.current = true;
    editing.cancel();
  };

  const onKeyDown = (e: KeyboardEvent) => {
    e.stopPropagation(); // keep grid keyboard navigation out of the editor
    if (e.key === "Escape") {
      e.preventDefault();
      cancel();
      returnFocus();
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (save()) returnFocus();
    } else if (e.key === "Tab") {
      e.preventDefault();
      if (save()) returnFocus(e.shiftKey ? -1 : 1);
    } else if (e.key.startsWith("Arrow") || e.key === "Home" || e.key === "End") {
      keyboard.current = true;
    }
  };

  const label = text.editCell(headerName(column));
  const common = {
    autoFocus: true,
    "aria-label": label,
    "aria-invalid": problem ? true : undefined,
    onKeyDown,
    onBlur: () => {
      save();
    },
    className: cn(
      inputClass,
      problem && "border-destructive ring-destructive/30",
    ),
  };

  return (
    // Clicks in the editor aren't clicks on the row (onRowClick), nor a new double-click.
    // oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions
    <div
      ref={wrapper}
      data-cell-editor=""
      className="relative h-full w-full py-1"
      onClick={stop}
      onDoubleClick={stop}
    >
      {type === "select" ? (
        <select
          {...common}
          value={draft}
          onPointerDown={() => {
            keyboard.current = false;
          }}
          onChange={(e) => {
            setDraft(e.target.value);
            setProblem(null);
            // Picked with the pointer: that's the choice. With the keyboard, Enter or leaving saves.
            if (!keyboard.current) save(e.target.value);
          }}
        >
          <option value="">—</option>
          {column.options?.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      ) : type === "boolean" ? (
        <span className="flex h-full items-center">
          <GridCheckbox
            {...common}
            className={problem ? "border-destructive" : undefined}
            checked={draft === "true"}
            onChange={(e) => {
              const next = String(e.target.checked);
              setDraft(next);
              save(next);
            }}
          />
        </span>
      ) : (
        <input
          {...common}
          type={
            type === "number" ? "number" : type === "date" ? "date" : "text"
          }
          inputMode={type === "number" ? "decimal" : undefined}
          value={draft}
          onChange={(e) => {
            setDraft(e.target.value);
            setProblem(null);
          }}
        />
      )}
      {problem && (
        <p
          role="alert"
          className="absolute start-0 top-full z-30 mt-1 w-max max-w-64 rounded-md bg-destructive px-2 py-1 text-xs text-white shadow-md"
        >
          {problem}
        </p>
      )}
    </div>
  );
}

function toDraft(type: string, value: unknown): string {
  if (value === null || value === undefined) return "";
  if (type === "date") return toDayKey(value) ?? "";
  return String(value);
}

function fromDraft(type: string, draft: string): unknown {
  if (type === "boolean") return draft === "true";
  if (draft.trim() === "") return null;
  if (type === "number") {
    const n = Number(draft);
    return Number.isFinite(n) ? n : null;
  }
  return type === "text" ? draft : draft.trim();
}
