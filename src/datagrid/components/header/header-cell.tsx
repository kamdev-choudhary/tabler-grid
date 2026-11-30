import {
  IconArrowDown,
  IconArrowUp,
  IconLayers,
  IconListFilter,
} from "../../../icons/glyphs.ts";
import { cn } from "../../../cn.ts";
import { useRef, useState, type DragEvent, type SyntheticEvent } from "react";
import { useGrid } from "../../core/context.ts";
import {
  DETAIL_COLUMN,
  SELECT_COLUMN,
  type GridHeader,
} from "../../core/features.ts";
import { columnAlign, headerName } from "../../core/format.ts";
import { moveColumn } from "../../utils/column-order.ts";
import { ALIGN_CLASS, columnStyle, pinnedEdgeClass } from "../../utils/style.ts";
import { GridCheckbox } from "../body/grid-checkbox.tsx";
import { ColumnMenu } from "./column-menu.tsx";

const DRAG_TYPE = "application/x-kab-grid-column";

export function HeaderCell({
  header,
  colIndex,
  tabbable,
}: {
  header: GridHeader;
  colIndex: number;
  /** The grid's one tab stop is this header cell. */
  tabbable: boolean;
}) {
  const { table, flags, grid, infinite, serverSide, text } = useGrid();
  const { column } = header;
  const def = column.columnDef.meta?.column;
  const [dropTarget, setDropTarget] = useState(false);
  const resizing = useRef(false);

  const style = columnStyle(column);
  const base = cn(
    "group/header relative flex h-full shrink-0 items-center bg-card text-xs font-medium text-muted-foreground select-none outline-none",
    "focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:ring-inset",
    pinnedEdgeClass(column),
  );
  // Keyboard: one cell of the grid like the body's (GridBody handles the keys).
  const cellProps = {
    role: "columnheader",
    tabIndex: tabbable ? 0 : -1,
    "aria-colindex": colIndex,
    "data-row": -1,
    "data-col": colIndex,
  } as const;

  if (column.id === SELECT_COLUMN) {
    // Pages: select the page. Infinite or server: what's loaded.
    const pageScoped = !infinite;
    const all = pageScoped
      ? table.getIsAllPageRowsSelected()
      : table.getIsAllRowsSelected();
    const some = pageScoped
      ? table.getIsSomePageRowsSelected()
      : table.getIsSomeRowsSelected();
    return (
      <div
        {...cellProps}
        className={cn(base, "justify-center")}
        style={style}
      >
        <GridCheckbox
          tabIndex={-1}
          aria-label={
            pageScoped ? text.selectAllOnPage : text.selectAllLoaded
          }
          checked={all}
          indeterminate={some && !all}
          onChange={(e) =>
            pageScoped
              ? table.toggleAllPageRowsSelected(e.target.checked)
              : table.toggleAllRowsSelected(e.target.checked)
          }
        />
      </div>
    );
  }
  if (column.id === DETAIL_COLUMN || !def)
    return (
      <div
        {...cellProps}
        aria-label={column.id === DETAIL_COLUMN ? text.details : undefined}
        className={base}
        style={style}
      >
        <span className="sr-only">
          {column.id === DETAIL_COLUMN ? text.details : ""}
        </span>
      </div>
    );

  const sorted = column.getIsSorted();
  const SortIcon = sorted === "asc" ? IconArrowUp : IconArrowDown;
  const sortIndex = column.getSortIndex();
  const multiSorted = grid.state.sorting.length > 1;
  const filtered = grid.state.filters.items.some((i) => i.field === column.id);
  const canReorder = flags.columnReorder && !column.getIsPinned();
  const align = columnAlign(def);

  const startResize = (e: SyntheticEvent) => {
    // Stops the native drag (and text selection) before it starts; the ref covers browsers
    // that start it anyway.
    if (e.type === "mousedown") e.preventDefault();
    e.stopPropagation();
    resizing.current = true;
    const done = () => {
      resizing.current = false;
      window.removeEventListener("mouseup", done);
      window.removeEventListener("touchend", done);
    };
    window.addEventListener("mouseup", done);
    window.addEventListener("touchend", done);
    header.getResizeHandler()(e);
  };

  const onDrop = (e: DragEvent) => {
    setDropTarget(false);
    const id = e.dataTransfer.getData(DRAG_TYPE);
    if (!id || id === column.id) return;
    e.preventDefault();
    grid.set("columnOrder", (current) =>
      moveColumn(table, current, id, column.id),
    );
  };

  return (
    <div
      {...cellProps}
      aria-sort={
        !column.getCanSort()
          ? undefined
          : sorted === "asc"
            ? "ascending"
            : sorted === "desc"
              ? "descending"
              : "none"
      }
      title={def.description}
      className={cn(base, dropTarget && "bg-secondary text-secondary-foreground")}
      style={style}
      draggable={canReorder}
      onDragStart={(e) => {
        if (resizing.current) {
          e.preventDefault();
          return;
        }
        e.dataTransfer.setData(DRAG_TYPE, column.id);
        e.dataTransfer.effectAllowed = "move";
      }}
      onDragOver={(e) => {
        if (!canReorder || !e.dataTransfer.types.includes(DRAG_TYPE)) return;
        e.preventDefault();
        setDropTarget(true);
      }}
      onDragLeave={() => setDropTarget(false)}
      onDrop={onDrop}
    >
      <button
        type="button"
        // The header cell is the tab stop; Enter there sorts.
        tabIndex={-1}
        disabled={!column.getCanSort()}
        onClick={column.getToggleSortingHandler()}
        className={cn(
          "flex h-full min-w-0 flex-1 items-center gap-1 px-4 outline-none",
          "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset disabled:cursor-default",
          ALIGN_CLASS[align],
          align === "end" && "flex-row-reverse",
        )}
        title={
          column.getCanSort() ? text.sortHint : undefined
        }
      >
        <span
          className={cn("truncate", (sorted || filtered) && "text-foreground")}
        >
          {headerName(def)}
        </span>
        {sorted && (
          <span className="flex shrink-0 items-center text-primary">
            <SortIcon
              size={13}
              aria-hidden="true"
            />
            {multiSorted && (
              <span className="text-[10px] tabular-nums">{sortIndex + 1}</span>
            )}
          </span>
        )}
        {filtered && (
          <IconListFilter
            size={13}
            className="shrink-0 text-primary"
            aria-label={text.filtered}
          />
        )}
        {!serverSide && grid.state.grouping.includes(column.id) && (
          <IconLayers
            size={13}
            className="shrink-0 text-primary"
            aria-label={text.grouped}
          />
        )}
      </button>

      {flags.columnMenu && (
        <span className="pe-1">
          <ColumnMenu
            column={column}
            highlighted={Boolean(sorted) || filtered}
          />
        </span>
      )}

      {column.getCanResize() && (
        <div
          // Mouse/touch only; keyboard users reset widths from the column menu.
          aria-hidden="true"
          onMouseDown={startResize}
          onTouchStart={startResize}
          onClick={(e) => e.stopPropagation()}
          onDoubleClick={() => column.resetSize()}
          className={cn(
            "absolute inset-y-0 -end-1 z-10 w-2 cursor-col-resize touch-none",
            // Centred with margins, not a translate, so it stays centred right to left.
            "after:absolute after:inset-y-2.5 after:inset-x-0 after:mx-auto after:w-0.5 after:rounded-full after:bg-primary after:opacity-0 hover:after:opacity-100",
            column.getIsResizing() && "after:opacity-100",
          )}
        />
      )}
    </div>
  );
}
