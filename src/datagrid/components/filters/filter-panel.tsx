import {
  isFilterItemComplete,
  type GridFilterItem,
  type GridFilterOperator,
} from "../../contract.ts";
import { Badge } from "../../../ui/badge.tsx";
import { Button } from "../../../ui/button.tsx";
import { Tooltip } from "../../../ui/tooltip.tsx";
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from "../../../ui/popover.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../../../ui/select.tsx";
import {
  IconListFilter,
  IconPlus,
  IconX,
} from "../../../icons/glyphs.ts";
import { useLayoutEffect, useMemo, useRef } from "react";
import { formatCount, gridLocale } from "../../core/locale.ts";
import { useGrid } from "../../core/context.ts";
import type { AnyRow } from "../../core/features.ts";
import {
  columnType,
  filterOperators,
  formatByType,
  getCellValue,
  headerName,
} from "../../core/format.ts";
import type { GridColumn, GridOption } from "../../types/column.ts";
import { FilterValueInput } from "./filter-value-input.tsx";

/** Most distinct values offered for a select filter built from the data. */
const MAX_DATA_OPTIONS = 200;

export const newFilterItem = (column: GridColumn<AnyRow>): GridFilterItem => ({
  id: Math.random().toString(36).slice(2, 10),
  field: column.field,
  operator: filterOperators(column)[0]!,
});

/** The Filters button and its panel: conditions combined with AND ("all") or OR ("any"). */
export function FilterPanel({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const gridValue = useGrid();
  const { grid, columns, props, text } = gridValue;
  const LOGIC_ITEMS = [
    { value: "and", label: text.filterLogicAnd },
    { value: "or", label: text.filterLogicOr },
  ];
  const { filters } = grid.state;
  const filterable = columns.filter((c) => c.filterable !== false);
  const byField = new Map(filterable.map((c) => [c.field, c]));

  // Select columns without `options` offer the values found in the data (client grids).
  const dataOptions = useMemo(() => {
    const result = new Map<string, GridOption[]>();
    for (const column of columns) {
      if (columnType(column) !== "select" || column.options) continue;
      const seen = new Set<string>();
      for (const row of props.rows ?? []) {
        const value = getCellValue(column, row);
        if (value !== null && value !== undefined && value !== "")
          seen.add(String(value));
        if (seen.size >= MAX_DATA_OPTIONS) break;
      }
      result.set(
        column.field,
        [...seen]
          .toSorted()
          .map((v) => ({ value: v, label: formatByType(column, v, text) })),
      );
    }
    return result;
  }, [columns, props.rows, text]);

  const setItems = (update: (items: GridFilterItem[]) => GridFilterItem[]) =>
    grid.set("filters", (f) => ({ ...f, items: update(f.items) }));
  const change = (index: number, patch: Partial<GridFilterItem>) =>
    setItems((items) =>
      items.map((item, i) => (i === index ? { ...item, ...patch } : item)),
    );

  const active = filters.items.length;
  // The badge counts what's filtering, like the chips: not conditions still being filled in.
  const complete = filters.items.filter(isFilterItemComplete).length;

  // Removing a condition moves focus to the next one's remove button, or to "Add filter".
  const list = useRef<HTMLDivElement>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  const focusAfterRemove = useRef<number | null>(null);
  useLayoutEffect(() => {
    const index = focusAfterRemove.current;
    if (index === null) return;
    focusAfterRemove.current = null;
    const buttons = list.current?.querySelectorAll<HTMLElement>("[data-filter-remove]");
    const next = buttons?.[Math.min(index, buttons.length - 1)];
    (next ?? addButton.current)?.focus();
  });

  return (
    <Popover
      open={open}
      onOpenChange={(next, details) => {
        // Stay open while focus moves into the panel's own selects (their lists are portalled).
        if (!next && details.reason === "focus-out") {
          details.cancel();
          return;
        }
        onOpenChange(next);
      }}
    >
      <Tooltip label={text.filters}>
        <PopoverTrigger
          render={
            <Button
              variant="ghost"
              size="icon-sm"
              className="relative text-muted-foreground hover:text-foreground aria-expanded:text-foreground"
              data-grid-filters-trigger=""
              aria-label={
                complete > 0
                  ? text.filtersActive(complete, formatCount(complete, gridLocale(gridValue)))
                  : text.filters
              }
            />
          }
        >
          <IconListFilter aria-hidden="true" />
          {complete > 0 && (
            <Badge
              className="absolute -end-1 -top-1 h-4 min-w-4 rounded-full border-2 border-card px-1 text-[10px] leading-none tabular-nums"
              aria-hidden="true"
            >
              {formatCount(complete, gridLocale(gridValue))}
            </Badge>
          )}
        </PopoverTrigger>
      </Tooltip>
      <PopoverContent
        align="end"
        className="w-[min(40rem,calc(100vw-2rem))] p-0"
      >
        <div className="flex items-center justify-between gap-3 border-b px-4 py-3">
          {/* Names the panel (aria-labelledby). */}
          <PopoverTitle className="font-medium text-foreground">
            {text.filters}
          </PopoverTitle>
          {active > 1 && props.enableFilterLogic !== false && (
            <Select
              items={LOGIC_ITEMS}
              value={filters.logic}
              onValueChange={(logic) => {
                if (logic === null) return;
                grid.set("filters", (f) => ({
                  ...f,
                  logic: logic as "and" | "or",
                }));
              }}
            >
              <SelectTrigger
                size="sm"
                className="w-44"
                aria-label={text.filterLogic}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {LOGIC_ITEMS.map((o) => (
                  <SelectItem key={o.value} value={o.value}>
                    {o.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </div>

        <div ref={list} className="max-h-[50vh] space-y-2 overflow-y-auto p-4">
          {active === 0 && (
            <p className="text-sm text-muted-foreground">
              {text.filtersEmpty}
            </p>
          )}
          {filters.items.map((item, index) => {
            const column = byField.get(item.field);
            if (!column) return null;
            return (
              <div
                key={item.id ?? index}
                className="flex flex-wrap items-center gap-2 sm:flex-nowrap"
              >
                <span className="w-10 shrink-0 text-xs text-muted-foreground">
                  {index === 0
                    ? text.filterWhere
                    : filters.logic === "and"
                      ? text.filterAnd
                      : text.filterOr}
                </span>
                <Select
                  items={filterable.map((c) => ({
                    value: c.field,
                    label: headerName(c),
                  }))}
                  value={item.field}
                  onValueChange={(field) => {
                    if (field === null) return;
                    const next = byField.get(field);
                    if (next)
                      change(index, { ...newFilterItem(next), id: item.id });
                  }}
                >
                  <SelectTrigger
                    size="sm"
                    className="w-36 shrink-0"
                    aria-label={text.filterColumn}
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {filterable.map((c) => (
                      <SelectItem key={c.field} value={c.field}>
                        {headerName(c)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Select
                  items={filterOperators(column).map((op) => ({
                    value: op,
                    label: text.operators[op],
                  }))}
                  value={item.operator}
                  onValueChange={(operator) => {
                    if (operator === null) return;
                    change(index, {
                      operator: operator as GridFilterOperator,
                      value: undefined,
                    });
                  }}
                >
                  <SelectTrigger
                    size="sm"
                    className="w-36 shrink-0"
                    aria-label={text.filterCondition}
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {filterOperators(column).map((op) => (
                      <SelectItem key={op} value={op}>
                        {text.operators[op]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FilterValueInput
                  // Remount when the condition changes so drafts start fresh.
                  key={`${item.field}-${item.operator}`}
                  column={column}
                  item={item}
                  options={
                    column.options ?? dataOptions.get(column.field) ?? []
                  }
                  onChange={(value) => change(index, { value })}
                />
                <Button
                  variant="ghost"
                  size="icon-sm"
                  className="shrink-0"
                  data-filter-remove=""
                  aria-label={text.removeFilterOn(headerName(column))}
                  onClick={() => {
                    focusAfterRemove.current = index;
                    setItems((items) => items.filter((_, i) => i !== index));
                  }}
                >
                  <IconX />
                </Button>
              </div>
            );
          })}
        </div>

        <div className="flex items-center justify-between gap-2 border-t px-4 py-3">
          <Button
            ref={addButton}
            variant="ghost"
            size="sm"
            disabled={filterable.length === 0}
            onClick={() =>
              setItems((items) => [...items, newFilterItem(filterable[0]!)])
            }
          >
            <IconPlus aria-hidden="true" /> {text.addFilter}
          </Button>
          {active > 0 && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                focusAfterRemove.current = 0;
                setItems(() => []);
              }}
            >
              {text.clearAllFilters}
            </Button>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
