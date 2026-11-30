import {
  GRID_OPERATOR_LABELS,
  GRID_VALUELESS_OPERATORS,
  isFilterItemComplete,
  type GridFilterItem,
} from "../../contract.ts";
import { Button } from "../../../ui/button.tsx";
import { Icon } from "../../../icons/index.ts";
import type { ReactNode } from "react";
import { useGrid } from "../../core/context.ts";
import type { AnyRow } from "../../core/features.ts";
import { formatByType, headerName } from "../../core/format.ts";
import type { GridColumn } from "../../types/column.ts";

/** What's narrowing or grouping the rows right now, each removable with one click. */
export function ActiveChips({ onEditFilters }: { onEditFilters: () => void }) {
  const { grid, byField, table, flags } = useGrid();
  const { filters, grouping } = grid.state;
  const items = filters.items.filter(isFilterItemComplete);
  const groups = flags.grouping ? grouping : [];
  if (items.length === 0 && groups.length === 0) return null;

  return (
    <div className="flex flex-wrap items-center gap-2 border-b px-3 py-2">
      {groups.length > 0 && (
        <>
          <span className="text-xs text-muted-foreground">Grouped by</span>
          {groups.map((field) => {
            const column = byField.get(field);
            return (
              <Chip
                key={field}
                icon="layers"
                onRemove={() =>
                  grid.set("grouping", (g) => g.filter((f) => f !== field))
                }
                removeLabel={`Stop grouping by ${column ? headerName(column) : field}`}
              >
                {column ? headerName(column) : field}
              </Chip>
            );
          })}
          <Button
            variant="ghost"
            size="sm"
            onClick={() =>
              table.toggleAllRowsExpanded(!table.getIsAllRowsExpanded())
            }
          >
            <Icon
              name={
                table.getIsAllRowsExpanded()
                  ? "chevrons-down-up"
                  : "chevrons-up-down"
              }
              aria-hidden="true"
            />
            {table.getIsAllRowsExpanded() ? "Collapse all" : "Expand all"}
          </Button>
        </>
      )}
      {items.length > 0 && (
        <>
          {groups.length > 0 && <span className="mx-1 h-4 w-px bg-border" />}
          {items.map((item, i) => {
            const column = byField.get(item.field);
            if (!column) return null;
            return (
              <Chip
                key={item.id ?? i}
                icon="list-filter"
                onClick={onEditFilters}
                onRemove={() =>
                  grid.set("filters", (f) => ({
                    ...f,
                    items: f.items.filter((x) => x !== item),
                  }))
                }
                removeLabel={`Remove filter on ${headerName(column)}`}
              >
                {i > 0 && (
                  <span className="text-secondary-foreground/70">
                    {filters.logic === "and" ? "and" : "or"}{" "}
                  </span>
                )}
                {describe(column, item)}
              </Chip>
            );
          })}
          <Button
            variant="ghost"
            size="sm"
            onClick={() => grid.set("filters", (f) => ({ ...f, items: [] }))}
          >
            Clear filters
          </Button>
        </>
      )}
    </div>
  );
}

function describe(column: GridColumn<AnyRow>, item: GridFilterItem): string {
  const op = GRID_OPERATOR_LABELS[item.operator];
  if (GRID_VALUELESS_OPERATORS.has(item.operator))
    return `${headerName(column)} ${op}`;
  const show = (v: unknown) =>
    v === null || v === "" ? "…" : formatByType(column, v) || String(v);
  const value = Array.isArray(item.value)
    ? item.operator === "between"
      ? `${show(item.value[0])} – ${show(item.value[1])}`
      : item.value.map(show).join(", ")
    : column.type === "boolean"
      ? item.value === true || item.value === "true"
        ? "Yes"
        : "No"
      : show(item.value);
  return `${headerName(column)} ${op} ${value}`;
}

function Chip({
  icon,
  children,
  onClick,
  onRemove,
  removeLabel,
}: {
  icon: "layers" | "list-filter";
  children: ReactNode;
  onClick?: () => void;
  onRemove: () => void;
  removeLabel: string;
}) {
  return (
    <span className="flex h-8 max-w-80 items-center gap-1.5 rounded-md bg-secondary ps-2.5 pe-1 text-[0.8125rem] font-medium text-secondary-foreground">
      <Icon
        name={icon}
        size={14}
        className="shrink-0"
        aria-hidden="true"
      />
      {onClick ? (
        <button
          type="button"
          onClick={onClick}
          className="truncate rounded-sm outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          {children}
        </button>
      ) : (
        <span className="truncate">{children}</span>
      )}
      <button
        type="button"
        aria-label={removeLabel}
        onClick={onRemove}
        className="flex size-6 shrink-0 items-center justify-center rounded-md text-secondary-foreground/70 transition-colors duration-200 ease-standard hover:bg-secondary-foreground/10 hover:text-secondary-foreground active:bg-secondary-foreground/15"
      >
        <Icon name="x" size={14} />
      </button>
    </span>
  );
}
