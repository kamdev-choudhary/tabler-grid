import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "../../ui/dropdown-menu.tsx";
import { Fragment, isValidElement, type ComponentType, type ReactNode } from "react";
import {
  IconEllipsisVertical,
} from "../../icons/glyphs.ts";
import type { GridColumn } from "../types/column.ts";
import { useGrid } from "../core/context.ts";

/** An icon component that takes `size`/`className` (tabler, lucide, ...), or any element. */
export type GridIcon =
  | ComponentType<{ size?: number | string; strokeWidth?: number | string; className?: string }>
  | ReactNode;

/** Draws a {@link GridIcon}: components get the grid's size and stroke, elements render as is. */
export function renderGridIcon(icon: GridIcon, size = 16): ReactNode {
  if (icon == null || typeof icon === "boolean" || typeof icon === "string" || typeof icon === "number") return icon;
  if (isValidElement(icon) || Array.isArray(icon)) return icon as ReactNode;
  const Glyph = icon as ComponentType<{ size?: number; strokeWidth?: number; className?: string; "aria-hidden"?: boolean }>;
  return <Glyph size={size} strokeWidth={1.8} className="shrink-0" aria-hidden />;
}

export type RowAction = {
  label: string;
  /**
   * An icon component, drawn at the grid's size and stroke (`icon: IconTrash` from
   * `@tabler/icons-react`, or any lucide/heroicons component), or a ready element
   * (`icon: <MySvg />`).
   */
  icon?: GridIcon;
  onSelect: () => void;
  /** Red, for removing or deleting. */
  destructive?: boolean;
  disabled?: boolean;
  /** Draws a divider above this item, to set a group apart. */
  separatorBefore?: boolean;
};

/**
 * A row's ⋯ menu: always the first column, pinned to the start, 48px wide, the menu opening
 * from the start. Leave it out when the person can't act
 * on rows (`...(canManage ? [actionsColumn(...)] : [])`). A row with no actions shows nothing.
 *
 *   actionsColumn<State>({
 *     label: (row) => row.name,
 *     items: (row) => [{ label: "Remove", icon: IconTrash, destructive: true, onSelect: () => remove(row) }],
 *   })
 */
export function actionsColumn<TRow>({
  label,
  items,
  field = "actions",
}: {
  /** Names the row for screen readers: "Actions for {label}". */
  label: (row: TRow) => string;
  items: (row: TRow) => RowAction[];
  /**
   * The column's field (its id). Default "actions"; set another when the data has an
   * `actions` field or the grid has two actions columns.
   */
  field?: string;
}): GridColumn<TRow> {
  return {
    field,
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
      return <RowActions actions={actions} rowLabel={label(row)} />;
    },
  };
}

/** The ⋯ button and its menu. A component, so it can read the grid's words from context. */
function RowActions({ actions, rowLabel }: { actions: RowAction[]; rowLabel: string }) {
  const { text } = useGrid();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={text.actionsFor(rowLabel)}
        // The cell is the grid's tab stop; Enter there opens this menu.
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="flex size-7 items-center justify-center rounded-md text-muted-foreground transition-colors duration-200 ease-standard outline-none hover:bg-foreground/8 hover:text-foreground active:bg-foreground/12 focus-visible:ring-3 focus-visible:ring-ring/50 data-popup-open:bg-foreground/8 data-popup-open:text-foreground"
      >
        <IconEllipsisVertical />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="min-w-48">
        {actions.map((action, i) => (
          // Labels can repeat (two "Remove"s): the position keeps keys apart.
          <Fragment key={`${i}:${action.label}`}>
            {action.separatorBefore && <DropdownMenuSeparator />}
            <DropdownMenuItem
              variant={action.destructive ? "destructive" : "default"}
              disabled={action.disabled}
              onClick={action.onSelect}
            >
              {renderGridIcon(action.icon)}
              {action.label}
            </DropdownMenuItem>
          </Fragment>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
