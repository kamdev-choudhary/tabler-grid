import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "../../ui/dropdown-menu.tsx";
import { Fragment } from "react";
import { Icon, type IconName } from "../../icons/index.ts";
import type { GridColumn } from "../types/column.ts";

export type RowAction = {
  label: string;
  icon?: IconName;
  onSelect: () => void;
  /** Red, for removing or deleting. */
  destructive?: boolean;
  disabled?: boolean;
  /** Draws a divider above this item, to set a group apart. */
  separatorBefore?: boolean;
};

/**
 * A row's ⋯ menu: always the first column, pinned to the start, 48px wide, the menu opening
 * from the start (docs/02-design/01-design-system.md). Leave it out when the person can't act
 * on rows (`...(canManage ? [actionsColumn(...)] : [])`). A row with no actions shows nothing.
 *
 *   actionsColumn<State>({
 *     label: (row) => row.name,
 *     items: (row) => [{ label: "Remove", icon: "trash-2", destructive: true, onSelect: () => remove(row) }],
 *   })
 */
export function actionsColumn<TRow>({
  label,
  items,
}: {
  /** Names the row for screen readers: "Actions for {label}". */
  label: (row: TRow) => string;
  items: (row: TRow) => RowAction[];
}): GridColumn<TRow> {
  return {
    field: "actions",
    headerName: "",
    width: 48,
    pinned: "start",
    sortable: false,
    filterable: false,
    searchable: false,
    hideable: false,
    resizable: false,
    pinnable: false,
    exportable: false,
    valueGetter: () => null,
    renderCell: ({ row }) => {
      const actions = items(row);
      if (actions.length === 0) return null;
      return (
        <DropdownMenu>
          <DropdownMenuTrigger
            aria-label={`Actions for ${label(row)}`}
            onClick={(e) => e.stopPropagation()}
            className="flex size-7 items-center justify-center rounded-md text-muted-foreground transition-colors duration-200 ease-standard outline-none hover:bg-foreground/8 hover:text-foreground active:bg-foreground/12 focus-visible:ring-3 focus-visible:ring-ring/50 data-popup-open:bg-foreground/8 data-popup-open:text-foreground"
          >
            <Icon name="ellipsis-vertical" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="min-w-48">
            {actions.map((action) => (
              <Fragment key={action.label}>
              {action.separatorBefore && <DropdownMenuSeparator />}
              <DropdownMenuItem
                variant={action.destructive ? "destructive" : "default"}
                disabled={action.disabled}
                onClick={action.onSelect}
              >
                {action.icon && <Icon name={action.icon} />}
                {action.label}
              </DropdownMenuItem>
              </Fragment>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      );
    },
  };
}
