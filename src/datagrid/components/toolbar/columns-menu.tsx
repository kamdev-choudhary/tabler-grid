import { Button } from "../../../ui/button.tsx";
import { Tooltip } from "../../../ui/tooltip.tsx";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "../../../ui/dropdown-menu.tsx";
import { MenuNote } from "./menu-note.tsx";
import {
  IconColumns3,
  IconEye,
  IconRotateCcw,
} from "../../../icons/glyphs.ts";
import { useGrid } from "../../core/context.ts";
import { headerName } from "../../core/format.ts";

/** Show or hide columns, and put columns back how they started. */
export function ColumnsMenu() {
  const { table, grid } = useGrid();
  const columns = table
    .getAllLeafColumns()
    .filter((c) => c.columnDef.meta?.column && c.getCanHide());
  const hidden = columns.filter((c) => !c.getIsVisible()).length;

  return (
    <DropdownMenu>
      <Tooltip label="Columns">
        <DropdownMenuTrigger
          render={
            <Button
              variant="ghost"
              size="icon-sm"
              className="relative text-muted-foreground hover:text-foreground aria-expanded:text-foreground"
              aria-label={
                hidden > 0
                  ? `Columns (${columns.length - hidden} of ${columns.length} shown)`
                  : "Columns"
              }
            />
          }
        >
          <IconColumns3 aria-hidden="true" />
          {hidden > 0 && (
            <span
              className="absolute -end-1 -top-1 size-2.5 rounded-full border-2 border-card bg-primary"
              aria-hidden="true"
            />
          )}
        </DropdownMenuTrigger>
      </Tooltip>
      <DropdownMenuContent
        align="end"
        className="max-h-96 w-56 overflow-y-auto"
      >
        <MenuNote className="text-xs font-normal text-muted-foreground">
          Drag headers to reorder. Use a header's ⋮ menu to pin.
        </MenuNote>
        <DropdownMenuSeparator />
        {columns.map((column) => (
          <DropdownMenuCheckboxItem
            key={column.id}
            checked={column.getIsVisible()}
            onCheckedChange={(on) => column.toggleVisibility(on)}
          >
            {headerName(column.columnDef.meta!.column!)}
          </DropdownMenuCheckboxItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem
          disabled={hidden === 0}
          onClick={() =>
            grid.set("columnVisibility", (v) =>
              Object.fromEntries(Object.keys(v).map((id) => [id, true])),
            )
          }
        >
          <IconEye /> Show all
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={() => {
            grid.set("columnVisibility", grid.start.columnVisibility);
            grid.set("columnOrder", grid.start.columnOrder);
            grid.set("columnPinning", grid.start.columnPinning);
            grid.set("columnSizing", grid.start.columnSizing);
          }}
        >
          <IconRotateCcw /> Reset columns
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
