import { Icon } from "../../../icons/index.ts";
import type { InputHTMLAttributes } from "react";
import { cn } from "../../../cn.ts";

/** The shared Checkbox look on a native input, so Shift-click and indeterminate keep working. */
export function GridCheckbox({
  indeterminate = false,
  className,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { indeterminate?: boolean }) {
  return (
    <span className="relative inline-grid size-[1.125rem] shrink-0 place-items-center">
      <input
        type="checkbox"
        ref={(el) => {
          if (el) el.indeterminate = indeterminate;
        }}
        className={cn(
          "peer col-start-1 row-start-1 size-full cursor-pointer appearance-none rounded-[0.3rem] border-2 border-input bg-transparent outline-none transition-[background-color,border-color,box-shadow] duration-150 ease-standard",
          "hover:border-foreground/60 hover:ring-6 hover:ring-foreground/6 focus-visible:ring-3 focus-visible:ring-ring/40",
          "checked:border-primary checked:bg-primary checked:hover:border-primary indeterminate:border-primary indeterminate:bg-primary indeterminate:hover:border-primary",
          "disabled:cursor-not-allowed disabled:opacity-50",
          className,
        )}
        {...props}
      />
      <Icon
        name="check"
        aria-hidden="true"
        className="pointer-events-none col-start-1 row-start-1 hidden size-3.5 stroke-[3] text-primary-foreground peer-checked:block peer-indeterminate:hidden"
      />
      <Icon
        name="minus"
        aria-hidden="true"
        className="pointer-events-none col-start-1 row-start-1 hidden size-3.5 stroke-[3] text-primary-foreground peer-indeterminate:block"
      />
    </span>
  );
}
