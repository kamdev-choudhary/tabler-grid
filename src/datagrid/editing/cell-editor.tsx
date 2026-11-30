import { toDayKey } from "../contract.ts";
import { cn } from "../../cn.ts";
import { useState, type KeyboardEvent } from "react";
import { useGrid } from "../core/context.ts";
import type { AnyRow } from "../core/features.ts";
import { columnType, headerName } from "../core/format.ts";
import type { GridColumn } from "../types/column.ts";
import { GridCheckbox } from "../components/body/grid-checkbox.tsx";

const inputClass =
  "h-full w-full min-w-0 rounded-md border border-ring bg-card px-2 text-sm outline-none ring-3 ring-ring/25";

/**
 * In-cell editor for one value, by column type. Enter or Tab saves, Escape cancels, leaving
 * the cell saves. A validation message keeps the editor open.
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
  const type = columnType(column);
  const [draft, setDraft] = useState(() => toDraft(type, value));
  const [problem, setProblem] = useState<string | null>(null);

  const save = (next = draft) => {
    const message = editing.commit(
      rowId,
      row,
      column,
      fromDraft(type, next),
      value,
    );
    setProblem(message);
    return message === null;
  };
  const onKeyDown = (e: KeyboardEvent) => {
    e.stopPropagation(); // keep grid keyboard navigation out of the editor
    if (e.key === "Escape") editing.cancel();
    if (e.key === "Enter" || e.key === "Tab") {
      if (!save()) e.preventDefault();
    }
  };
  const label = text.editCell(headerName(column));
  const common = {
    autoFocus: true,
    "aria-label": label,
    "aria-invalid": problem ? true : undefined,
    onKeyDown,
    onBlur: () => save(),
    className: cn(
      inputClass,
      problem && "border-destructive ring-destructive/30",
    ),
  };

  return (
    <div className="relative h-full w-full py-1">
      {type === "select" ? (
        <select
          {...common}
          value={draft}
          onChange={(e) => {
            setDraft(e.target.value);
            save(e.target.value);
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
