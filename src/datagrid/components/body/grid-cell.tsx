import { IconChevronRight, IconCircleAlert } from "../../../icons/glyphs.ts";
import { cn } from "../../../cn.ts";
import type { MouseEvent, ReactNode } from "react";
import { useGrid } from "../../core/context.ts";
import {
  DETAIL_COLUMN,
  SELECT_COLUMN,
  type GridCell as GridCellType,
} from "../../core/features.ts";
import {
  columnAlign,
  columnType,
  formatAggregate,
  formatByType,
  formatCellValue,
} from "../../core/format.ts";
import { formatCount, gridLocale } from "../../core/locale.ts";
import { CellEditor } from "../../editing/cell-editor.tsx";
import { GridCheckbox } from "./grid-checkbox.tsx";
import {
  ALIGN_CLASS,
  columnStyle,
  pinnedEdgeClass,
} from "../../utils/style.ts";

const stop = (e: MouseEvent) => e.stopPropagation();

/** One body cell: checkbox, detail toggle, group header, total, editor or value. */
export function GridCell({
  cell,
  rowIndex,
  colIndex,
  active,
}: {
  cell: GridCellType;
  rowIndex: number;
  colIndex: number;
  /** The cell keyboard focus returns to (reachable with Tab). */
  active: boolean;
}) {
  const grid = useGrid();
  const { editing, byField, text } = grid;
  const locale = gridLocale(grid);
  const { row, column } = cell;
  const def = byField.get(column.id);

  const base = cn(
    "flex h-full shrink-0 items-center overflow-hidden px-4 outline-none",
    "focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:ring-inset",
    // Pinned cells need their own background so scrolling content doesn't show through.
    column.getIsPinned() &&
      "bg-card group-hover/row:bg-(--grid-row-hover) group-data-[selected=true]/row:bg-(--grid-row-selected) group-data-[selected=true]/row:group-hover/row:bg-(--grid-row-selected-hover)",
    pinnedEdgeClass(column),
  );
  const cellProps = {
    role: "gridcell",
    tabIndex: active ? 0 : -1,
    "aria-colindex": colIndex,
    "data-row": rowIndex,
    "data-col": colIndex,
    style: columnStyle(column),
  } as const;

  if (column.id === SELECT_COLUMN)
    return (
      <div {...cellProps} className={cn(base, "justify-center px-0")}>
        {row.getCanSelect() && (
          <GridCheckbox
            tabIndex={-1}
            aria-label={text.selectRow}
            checked={row.getIsSelected()}
            onClick={stop}
            // The handler reads Shift from the click event for range selection.
            onChange={row.getToggleSelectedHandler()}
          />
        )}
      </div>
    );

  if (column.id === DETAIL_COLUMN)
    return (
      <div {...cellProps} className={cn(base, "justify-center px-0")}>
        {!row.getIsGrouped() && row.getCanExpand() && (
          <button
            type="button"
            tabIndex={-1}
            aria-label={
              row.getIsExpanded() ? text.hideDetails : text.showDetails
            }
            aria-expanded={row.getIsExpanded()}
            onClick={(e) => {
              e.stopPropagation();
              row.toggleExpanded();
            }}
            className="flex size-7 items-center justify-center rounded-md text-muted-foreground transition-colors duration-200 ease-standard hover:bg-foreground/8 hover:text-foreground active:bg-foreground/12"
          >
            <IconChevronRight
              size={16}
              className={cn(
                "transition-transform",
                // Points the reading direction when closed, down when open.
                row.getIsExpanded() ? "rotate-90" : "rtl:-scale-x-100",
              )}
            />
          </button>
        )}
      </div>
    );

  if (!def) return <div {...cellProps} className={base} />;
  const align = ALIGN_CLASS[columnAlign(def)];

  // Group header cell: toggle, value and how many rows it holds.
  if (cell.getIsGrouped()) {
    const count = row.subRows.length;
    return (
      <div
        {...cellProps}
        className={cn(base, "gap-1 font-medium text-foreground")}
      >
        <button
          type="button"
          tabIndex={-1}
          data-group-toggle=""
          onClick={(e) => {
            e.stopPropagation();
            row.toggleExpanded();
          }}
          aria-expanded={row.getIsExpanded()}
          className="flex min-w-0 items-center gap-1 rounded hover:text-primary"
          style={{ paddingInlineStart: row.depth * 16 }}
        >
          <IconChevronRight
            size={16}
            className={cn(
              "shrink-0 transition-transform",
              row.getIsExpanded() ? "rotate-90" : "rtl:-scale-x-100",
            )}
            aria-hidden="true"
          />
          <span className="truncate">
            {formatByType(def, cell.getValue(), text, locale) ||
              text.emptyGroup}
          </span>
          <span
            aria-hidden="true"
            className="shrink-0 text-xs font-normal text-muted-foreground tabular-nums"
          >
            ({formatCount(count, locale)})
          </span>
          <span className="sr-only">
            {", "}
            {text.groupRowCount(count, formatCount(count, locale))}
          </span>
        </button>
      </div>
    );
  }
  if (cell.getIsAggregated())
    return (
      <div
        {...cellProps}
        className={cn(base, align, "font-medium text-foreground tabular-nums")}
      >
        <span className="truncate">
          {formatAggregate(def, cell.getValue(), text, locale)}
        </span>
      </div>
    );
  if (cell.getIsPlaceholder()) return <div {...cellProps} className={base} />;

  const isEditing =
    editing.editing?.rowId === row.id && editing.editing.field === column.id;
  const override = editing.override(row.id, column.id);
  const value = override ? override.value : cell.getValue();
  const error = editing.error(row.id, column.id);
  const saving = editing.isSaving(row.id, column.id);
  const editable =
    typeof def.editable === "function"
      ? def.editable(row.original)
      : def.editable;

  if (isEditing)
    return (
      <div {...cellProps} className={cn(base, "overflow-visible px-1")}>
        <CellEditor
          rowId={row.id}
          row={row.original}
          column={def}
          value={value ?? null}
        />
      </div>
    );

  const formatted = formatCellValue(
    def,
    value ?? null,
    row.original,
    text,
    locale,
  );
  return (
    <div
      {...cellProps}
      data-editable={editable ? "true" : undefined}
      title={error ?? (formatted || undefined)}
      onDoubleClick={
        editable ? () => editing.start(row.id, column.id) : undefined
      }
      className={cn(
        base,
        align,
        columnType(def) === "number" && "tabular-nums",
        editable && "cursor-cell",
        error && "ring-2 ring-destructive ring-inset",
        saving && "opacity-60",
      )}
    >
      {def.renderCell ? (
        // Custom content truncates too: nested items may shrink, and leaf text ends in "…".
        <div className="flex min-w-0 max-w-full items-center [&_*]:min-w-0 [&_:is(span,p,a,div):not(:has(*))]:truncate">
          {renderCustom(
            def.renderCell({
              row: row.original,
              field: def.field,
              value: value ?? null,
              formatted,
            }),
          )}
        </div>
      ) : (
        <span className="truncate">{formatted}</span>
      )}
      {error && (
        <IconCircleAlert
          size={14}
          className="ms-1 shrink-0 text-destructive"
          aria-label={error}
        />
      )}
    </div>
  );
}

/** Bare text from renderCell gets its own element, so it can end in "…". */
function renderCustom(content: ReactNode): ReactNode {
  return typeof content === "string" || typeof content === "number" ? (
    <span className="truncate">{content}</span>
  ) : (
    content
  );
}
