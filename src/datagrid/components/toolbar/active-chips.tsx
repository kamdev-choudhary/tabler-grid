import {
  GRID_VALUELESS_OPERATORS,
  isFilterItemComplete,
  type GridFilterItem,
} from "../../contract.ts";
import { Button } from "../../../ui/button.tsx";
import {
  IconChevronsDownUp,
  IconChevronsUpDown,
  IconLayers,
  IconListFilter,
  IconX,
} from "../../../icons/glyphs.ts";
import type { IconComponent } from "../../../icons/create-icon.tsx";
import { useLayoutEffect, useRef, type MouseEvent, type ReactNode } from "react";
import { useGrid } from "../../core/context.ts";
import type { AnyRow } from "../../core/features.ts";
import { formatByType, headerName } from "../../core/format.ts";
import { gridLocale } from "../../core/locale.ts";
import type { GridColumn } from "../../types/column.ts";
import type { GridLocaleText } from "../../core/locale-text.ts";

/** What's narrowing or grouping the rows right now, each removable with one click. */
export function ActiveChips({ onEditFilters }: { onEditFilters: () => void }) {
  const gridValue = useGrid();
  const { grid, byField, table, flags, text } = gridValue;
  const locale = gridLocale(gridValue);

  // Removing a chip moves focus to the next chip, or (none left) the Filters button.
  const pending = useRef<{ root: Element; index: number } | null>(null);
  useLayoutEffect(() => {
    const target = pending.current;
    if (!target) return;
    pending.current = null;
    const buttons = target.root.querySelectorAll<HTMLElement>("[data-chip-remove]");
    const next =
      buttons[Math.min(target.index, buttons.length - 1)] ??
      target.root.querySelector<HTMLElement>("[data-grid-filters-trigger]") ??
      target.root.querySelector<HTMLElement>("[data-grid-columns-trigger]");
    next?.focus();
  });
  const removing = (e: MouseEvent<HTMLElement>, remove: () => void) => {
    const root = e.currentTarget.closest("[data-tablergrid]");
    if (root) {
      const buttons = [...root.querySelectorAll("[data-chip-remove]")];
      pending.current = { root, index: Math.max(0, buttons.indexOf(e.currentTarget)) };
    }
    remove();
  };

  const ExpandIcon = table.getIsAllRowsExpanded() ? IconChevronsDownUp : IconChevronsUpDown;
  const { filters, grouping } = grid.state;
  const items = filters.items.filter(isFilterItemComplete);
  const groups = flags.grouping ? grouping : [];
  if (items.length === 0 && groups.length === 0) return null;

  return (
    <div className="flex flex-wrap items-center gap-2 border-b px-3 py-2">
      {groups.length > 0 && (
        <>
          <span className="text-xs text-muted-foreground">{text.groupedBy}</span>
          {groups.map((field) => {
            const column = byField.get(field);
            return (
              <Chip
                key={field}
                icon={IconLayers}
                onRemove={(e) =>
                  removing(e, () =>
                    grid.set("grouping", (g) => g.filter((f) => f !== field)),
                  )
                }
                removeLabel={text.stopGroupingBy(column ? headerName(column) : field)}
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
            <ExpandIcon
              aria-hidden="true"
            />
            {table.getIsAllRowsExpanded() ? text.collapseAll : text.expandAll}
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
                icon={IconListFilter}
                onClick={onEditFilters}
                onRemove={(e) =>
                  removing(e, () =>
                    grid.set("filters", (f) => ({
                      ...f,
                      items: f.items.filter((x) => x !== item),
                    })),
                  )
                }
                removeLabel={text.removeFilterOn(headerName(column))}
              >
                {i > 0 && (
                  <span className="text-secondary-foreground/70">
                    {filters.logic === "and" ? text.chipAnd : text.chipOr}{" "}
                  </span>
                )}
                {describe(column, item, text, locale)}
              </Chip>
            );
          })}
          <Button
            variant="ghost"
            size="sm"
            onClick={(e) => {
              const root = e.currentTarget.closest("[data-tablergrid]");
              // Focus goes to the Filters button (or a grouping chip still there).
              if (root) pending.current = { root, index: Number.MAX_SAFE_INTEGER };
              grid.set("filters", (f) => ({ ...f, items: [] }));
            }}
          >
            {text.clearFilters}
          </Button>
        </>
      )}
    </div>
  );
}

function describe(
  column: GridColumn<AnyRow>,
  item: GridFilterItem,
  text: GridLocaleText,
  locale: string | undefined,
): string {
  const op = text.operators[item.operator];
  if (GRID_VALUELESS_OPERATORS.has(item.operator))
    return `${headerName(column)} ${op}`;
  const show = (v: unknown) =>
    v === null || v === ""
      ? text.chipBlank
      : formatByType(column, v, text, locale) || String(v);
  const value = Array.isArray(item.value)
    ? item.operator === "between"
      ? text.chipRange(show(item.value[0]), show(item.value[1]))
      : item.value.map(show).join(text.chipListSeparator)
    : column.type === "boolean"
      ? item.value === true || item.value === "true"
        ? text.yes
        : text.no
      : show(item.value);
  return `${headerName(column)} ${op} ${value}`;
}

function Chip({
  icon: Glyph,
  children,
  onClick,
  onRemove,
  removeLabel,
}: {
  icon: IconComponent;
  children: ReactNode;
  onClick?: () => void;
  onRemove: (e: MouseEvent<HTMLElement>) => void;
  removeLabel: string;
}) {
  return (
    <span className="flex h-8 max-w-80 items-center gap-1.5 rounded-md bg-secondary ps-2.5 pe-1 text-[0.8125rem] font-medium text-secondary-foreground">
      <Glyph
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
        data-chip-remove=""
        aria-label={removeLabel}
        onClick={onRemove}
        className="flex size-6 shrink-0 items-center justify-center rounded-md text-secondary-foreground/70 transition-colors duration-200 ease-standard hover:bg-secondary-foreground/10 hover:text-secondary-foreground active:bg-secondary-foreground/15"
      >
        <IconX size={14} />
      </button>
    </span>
  );
}
