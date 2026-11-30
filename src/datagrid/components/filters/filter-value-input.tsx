import {
  GRID_LIST_OPERATORS,
  GRID_RANGE_OPERATORS,
  GRID_VALUELESS_OPERATORS,
  type GridFilterItem,
} from "../../contract.ts";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "../../../ui/dropdown-menu.tsx";
import { Input } from "../../../ui/input.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../../../ui/select.tsx";
import {
  IconChevronDown,
} from "../../../icons/glyphs.ts";
import { useState } from "react";
import { useGrid } from "../../core/context.ts";
import { columnType, headerName } from "../../core/format.ts";
import type { AnyRow } from "../../core/features.ts";
import { useDebouncedCallback } from "../../hooks/use-debounced-callback.ts";
import type { GridColumn, GridOption } from "../../types/column.ts";

type Value = GridFilterItem["value"];

/** The value part of one filter condition, by column type and operator. */
export function FilterValueInput({
  column,
  item,
  options,
  onChange,
}: {
  column: GridColumn<AnyRow>;
  item: GridFilterItem;
  /** Choices for select columns (from the column, or the values in the data). */
  options: readonly GridOption[];
  onChange: (value: Value) => void;
}) {
  const { text } = useGrid();
  const type = columnType(column);
  const label = text.filterValue(headerName(column));
  const BOOLEAN_ITEMS = [
    { value: "true", label: text.yes },
    { value: "false", label: text.no },
  ];
  if (GRID_VALUELESS_OPERATORS.has(item.operator))
    return <div className="flex-1" />;

  if (type === "boolean")
    return (
      <Select
        items={BOOLEAN_ITEMS}
        value={item.value === undefined ? null : String(item.value)}
        onValueChange={(v) => {
          if (v !== null) onChange(v === "true");
        }}
      >
        <SelectTrigger size="sm" className="w-full flex-1" aria-label={label}>
          <SelectValue placeholder={text.filterChoose} />
        </SelectTrigger>
        <SelectContent>
          {BOOLEAN_ITEMS.map((o) => (
            <SelectItem key={o.value} value={o.value}>
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    );

  if (type === "select") {
    if (GRID_LIST_OPERATORS.has(item.operator)) {
      const chosen = Array.isArray(item.value) ? item.value.map(String) : [];
      return (
        <DropdownMenu>
          <DropdownMenuTrigger
            aria-label={label}
            className="flex h-8 min-w-0 flex-1 items-center justify-between gap-2 rounded-md border border-input bg-background pe-2.5 ps-3 text-sm shadow-field transition-[background-color,border-color,box-shadow] duration-200 ease-standard hover:border-foreground/30 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/25 focus-visible:outline-none data-popup-open:border-ring data-popup-open:bg-card"
          >
            <span className="truncate">
              {chosen.length === 0
                ? text.filterChooseValues
                : chosen
                    .map((v) => options.find((o) => o.value === v)?.label ?? v)
                    .join(", ")}
            </span>
            <IconChevronDown
              size={14}
              className="shrink-0 opacity-50"
            />
          </DropdownMenuTrigger>
          <DropdownMenuContent className="max-h-72 min-w-56 overflow-y-auto">
            {options.map((o) => (
              <DropdownMenuCheckboxItem
                key={o.value}
                checked={chosen.includes(o.value)}
                onCheckedChange={(on) =>
                  onChange(
                    on
                      ? [...chosen, o.value]
                      : chosen.filter((v) => v !== o.value),
                  )
                }
              >
                {o.label}
              </DropdownMenuCheckboxItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      );
    }
    return (
      <Select
        items={options}
        value={typeof item.value === "string" ? item.value : null}
        onValueChange={(v) => {
          if (v !== null) onChange(v);
        }}
      >
        <SelectTrigger
          size="sm"
          className="w-full min-w-0 flex-1"
          aria-label={label}
        >
          <SelectValue placeholder={text.filterChoose} />
        </SelectTrigger>
        <SelectContent>
          {options.map((o) => (
            <SelectItem key={o.value} value={o.value}>
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    );
  }

  const inputType =
    type === "number" ? "number" : type === "date" ? "date" : "text";
  if (GRID_RANGE_OPERATORS.has(item.operator)) {
    const [from, to] = Array.isArray(item.value) ? item.value : [null, null];
    return (
      <div className="flex min-w-0 flex-1 items-center gap-1">
        <TextValue
          type={inputType}
          label={text.filterValueFrom(headerName(column))}
          placeholder={text.filterFromPlaceholder}
          value={from ?? ""}
          onChange={(v) => onChange([parse(type, v), to ?? null])}
        />
        <TextValue
          type={inputType}
          label={text.filterValueTo(headerName(column))}
          placeholder={text.filterToPlaceholder}
          value={to ?? ""}
          onChange={(v) => onChange([from ?? null, parse(type, v)])}
        />
      </div>
    );
  }
  return (
    <TextValue
      type={inputType}
      label={label}
      placeholder={type === "text" ? text.filterValuePlaceholder : undefined}
      value={
        typeof item.value === "string" || typeof item.value === "number"
          ? item.value
          : ""
      }
      onChange={(v) => onChange(parse(type, v))}
    />
  );
}

/** An input that keeps what's typed and reports it after a short pause. */
function TextValue({
  type,
  label,
  placeholder,
  value,
  onChange,
}: {
  type: string;
  label: string;
  placeholder?: string;
  value: string | number;
  onChange: (value: string) => void;
}) {
  const [draft, setDraft] = useState(String(value));
  const report = useDebouncedCallback(onChange, type === "text" ? 300 : 150);
  return (
    <Input
      type={type}
      aria-label={label}
      placeholder={placeholder}
      value={draft}
      onChange={(e) => {
        setDraft(e.target.value);
        report(e.target.value);
      }}
      className="h-8 min-w-0 flex-1"
    />
  );
}

function parse(type: string, raw: string): string | number | null {
  if (raw === "") return type === "text" ? "" : null;
  if (type === "number") {
    const n = Number(raw);
    return Number.isFinite(n) ? n : null;
  }
  return raw;
}
