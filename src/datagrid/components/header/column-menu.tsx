import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "../../../ui/dropdown-menu.tsx";
import { Icon } from "../../../icons/index.ts";
import { cn } from "../../../cn.ts";
import { useGrid, useGridUi } from "../../core/context.ts";
import type { GridTableColumn } from "../../core/features.ts";
import { headerName } from "../../core/format.ts";

/** The ⋮ menu on a column header: sort, filter, group, pin, hide, reset width. */
export function ColumnMenu({ column }: { column: GridTableColumn }) {
  const { flags, grid } = useGrid();
  const { openFilters } = useGridUi();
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
        aria-label={`${headerName(def)} column menu`}
        onClick={(e) => e.stopPropagation()}
        className={cn(
          "flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-[opacity,background-color] duration-200 ease-standard",
          "opacity-0 group-hover/header:opacity-100 hover:bg-foreground/8 hover:text-foreground active:bg-foreground/12 focus-visible:opacity-100 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none data-popup-open:bg-foreground/8 data-popup-open:text-foreground data-popup-open:opacity-100",
        )}
      >
        <Icon name="ellipsis-vertical" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-52">
        {column.getCanSort() && (
          <>
            <DropdownMenuItem
              disabled={sorted === "asc"}
              onClick={() => column.toggleSorting(false)}
            >
              <Icon name="arrow-up" /> Sort ascending
            </DropdownMenuItem>
            <DropdownMenuItem
              disabled={sorted === "desc"}
              onClick={() => column.toggleSorting(true)}
            >
              <Icon name="arrow-down" /> Sort descending
            </DropdownMenuItem>
            {sorted && (
              <DropdownMenuItem onClick={() => column.clearSorting()}>
                <Icon name="arrow-up-down" /> Clear sort
              </DropdownMenuItem>
            )}
            <DropdownMenuSeparator />
          </>
        )}
        {filterable && (
          <DropdownMenuItem onClick={() => openFilters(column.id)}>
            <Icon name="list-filter" /> Filter…
          </DropdownMenuItem>
        )}
        {column.getCanGroup() && (
          <DropdownMenuItem onClick={() => column.toggleGrouping()}>
            <Icon name="layers" />
            {grouped ? "Stop grouping" : `Group by ${headerName(def)}`}
          </DropdownMenuItem>
        )}
        {(filterable || column.getCanGroup()) && <DropdownMenuSeparator />}
        {column.getCanPin() && (
          <>
            {pinned !== "start" && (
              <DropdownMenuItem onClick={() => column.pin("start")}>
                <Icon name="arrow-left-to-line" /> Pin to start
              </DropdownMenuItem>
            )}
            {pinned !== "end" && (
              <DropdownMenuItem onClick={() => column.pin("end")}>
                <Icon name="arrow-right-to-line" /> Pin to end
              </DropdownMenuItem>
            )}
            {pinned && (
              <DropdownMenuItem onClick={() => column.pin(false)}>
                <Icon name="pin-off" /> Unpin
              </DropdownMenuItem>
            )}
          </>
        )}
        {column.getCanResize() && (
          <DropdownMenuItem onClick={() => column.resetSize()}>
            <Icon name="rotate-ccw" /> Reset width
          </DropdownMenuItem>
        )}
        {column.getCanHide() && (
          <DropdownMenuItem onClick={() => column.toggleVisibility(false)}>
            <Icon name="eye-off" /> Hide column
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
