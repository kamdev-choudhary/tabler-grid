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
import { formatCount, gridLocale } from "../../core/locale.ts";

/** Show or hide columns, and put columns back how they started. */
export function ColumnsMenu() {
  const gridValue = useGrid();
  const { table, grid, text } = gridValue;
  const locale = gridLocale(gridValue);
  const columns = table
    .getAllLeafColumns()
    .filter((c) => c.columnDef.meta?.column && c.getCanHide());
  const hidden = columns.filter((c) => !c.getIsVisible()).length;

  return (
    <DropdownMenu>
      <Tooltip label={text.columns}>
        <DropdownMenuTrigger
          render={
            <Button
              variant="ghost"
              size="icon-sm"
              className="relative text-muted-foreground hover:text-foreground aria-expanded:text-foreground"
              data-grid-columns-trigger=""
              aria-label={
                hidden > 0
                  ? text.columnsShown(
                      formatCount(columns.length - hidden, locale),
                      formatCount(columns.length, locale),
                    )
                  : text.columns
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
          {text.columnsHint}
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
          <IconEye /> {text.showAllColumns}
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={() => {
            grid.set("columnVisibility", grid.start.columnVisibility);
            grid.set("columnOrder", grid.start.columnOrder);
            grid.set("columnPinning", grid.start.columnPinning);
            grid.set("columnSizing", grid.start.columnSizing);
          }}
        >
          <IconRotateCcw /> {text.resetColumns}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
