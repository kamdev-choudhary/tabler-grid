import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "../../../ui/dropdown-menu.tsx";
import {
  IconArrowDown,
  IconArrowLeftToLine,
  IconArrowRightToLine,
  IconArrowUp,
  IconArrowUpDown,
  IconEllipsisVertical,
  IconEyeOff,
  IconLayers,
  IconListFilter,
  IconPinOff,
  IconRotateCcw,
} from "../../../icons/glyphs.ts";
import { cn } from "../../../cn.ts";
import { useRef } from "react";
import { useGrid, useGridUi } from "../../core/context.ts";
import type { GridTableColumn } from "../../core/features.ts";
import { headerName } from "../../core/format.ts";

/** The ⋮ menu on a column header: sort, filter, group, pin, hide, reset width. */
export function ColumnMenu({
  column,
  highlighted = false,
}: {
  column: GridTableColumn;
  /** Sorted or filtered: keep the button visible, not only on hover. */
  highlighted?: boolean;
}) {
  const { flags, grid, text } = useGrid();
  const { openFilters } = useGridUi();
  const trigger = useRef<HTMLButtonElement>(null);
  const def = column.columnDef.meta?.column;
  if (!def) return null;

  const sorted = column.getIsSorted();
  const pinned = column.getIsPinned();
  const filterable = flags.filters && def.filterable !== false;
  const grouped = grid.state.grouping.includes(column.id);
  // Nothing to offer (e.g. an actions column): no menu button at all.
  if (
    !column.getCanSort() &&
    !filterable &&
    !column.getCanGroup() &&
    !column.getCanPin() &&
    !column.getCanResize() &&
    !column.getCanHide()
  )
    return null;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        ref={trigger}
        aria-label={text.columnMenu(headerName(def))}
        // The header cell is the tab stop; Alt+ArrowDown or F2 there opens this.
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className={cn(
          "flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-[opacity,background-color] duration-200 ease-standard",
          // Hidden until hover, except where there's no hover (touch), when the header has
          // keyboard focus, or when the column is sorted or filtered.
          !highlighted &&
            "opacity-0 group-hover/header:opacity-100 group-focus-within/header:opacity-100 [@media(hover:none)]:opacity-100",
          "hover:bg-foreground/8 hover:text-foreground active:bg-foreground/12 focus-visible:opacity-100 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none data-popup-open:bg-foreground/8 data-popup-open:text-foreground data-popup-open:opacity-100",
        )}
      >
        <IconEllipsisVertical />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-52">
        {column.getCanSort() && (
          <>
            <DropdownMenuItem
              disabled={sorted === "asc"}
              onClick={() => column.toggleSorting(false)}
            >
              <IconArrowUp /> {text.sortAscending}
            </DropdownMenuItem>
            <DropdownMenuItem
              disabled={sorted === "desc"}
              onClick={() => column.toggleSorting(true)}
            >
              <IconArrowDown /> {text.sortDescending}
            </DropdownMenuItem>
            {sorted && (
              <DropdownMenuItem onClick={() => column.clearSorting()}>
                <IconArrowUpDown /> {text.clearSort}
              </DropdownMenuItem>
            )}
            <DropdownMenuSeparator />
          </>
        )}
        {filterable && (
          <DropdownMenuItem onClick={() => openFilters(column.id)}>
            <IconListFilter /> {text.filter}
          </DropdownMenuItem>
        )}
        {column.getCanGroup() && (
          <DropdownMenuItem onClick={() => column.toggleGrouping()}>
            <IconLayers />
            {grouped ? text.stopGrouping : text.groupBy(headerName(def))}
          </DropdownMenuItem>
        )}
        {(filterable || column.getCanGroup()) && <DropdownMenuSeparator />}
        {column.getCanPin() && (
          <>
            {pinned !== "start" && (
              <DropdownMenuItem onClick={() => column.pin("start")}>
                <IconArrowLeftToLine className="rtl:-scale-x-100" />{" "}
                {text.pinToStart}
              </DropdownMenuItem>
            )}
            {pinned !== "end" && (
              <DropdownMenuItem onClick={() => column.pin("end")}>
                <IconArrowRightToLine className="rtl:-scale-x-100" />{" "}
                {text.pinToEnd}
              </DropdownMenuItem>
            )}
            {pinned && (
              <DropdownMenuItem onClick={() => column.pin(false)}>
                <IconPinOff /> {text.unpin}
              </DropdownMenuItem>
            )}
          </>
        )}
        {column.getCanResize() && (
          <DropdownMenuItem onClick={() => column.resetSize()}>
            <IconRotateCcw /> {text.resetWidth}
          </DropdownMenuItem>
        )}
        {column.getCanHide() && (
          <DropdownMenuItem
            onClick={() => {
              // The menu's button goes with the column: hand focus to the Columns button,
              // where it can be shown again.
              const columnsButton = trigger.current
                ?.closest("[data-tablergrid]")
                ?.querySelector<HTMLElement>("[data-grid-columns-trigger]");
              column.toggleVisibility(false);
              if (columnsButton) setTimeout(() => columnsButton.focus(), 0);
            }}
          >
            <IconEyeOff /> {text.hideColumn}
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
