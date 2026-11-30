import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../../../ui/select.tsx";
import { useContext } from "react";
import { GridContext } from "../../core/context.ts";
import { DEFAULT_LOCALE_TEXT } from "../../core/locale-text.ts";

/** A compact select for a page's own toolbar controls (`toolbarActions`). */
export function GridSelect({
  value,
  onValueChange,
  options,
  placeholder,
  className,
  disabled,
  "aria-label": ariaLabel,
}: {
  value: string;
  onValueChange: (value: string) => void;
  options: readonly { value: string; label: string }[];
  placeholder?: string;
  className?: string;
  disabled?: boolean;
  "aria-label"?: string;
}) {
  // Inside a grid (toolbarActions), the grid's localeText words it ("Select" by default).
  const text = useContext(GridContext)?.text ?? DEFAULT_LOCALE_TEXT;
  return (
    <Select
      items={options}
      value={value}
      disabled={disabled}
      onValueChange={(next) => {
        if (next !== null) onValueChange(next as string);
      }}
    >
      <SelectTrigger size="sm" className={className} aria-label={ariaLabel}>
        <SelectValue placeholder={placeholder ?? text.selectPlaceholder} />
      </SelectTrigger>
      <SelectContent>
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
