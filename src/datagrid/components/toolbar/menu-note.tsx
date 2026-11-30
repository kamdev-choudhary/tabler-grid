import type { ComponentProps } from "react";
import { cn } from "../../../cn.ts";

/** A line of text in a menu. Not DropdownMenuLabel: that is a Menu.GroupLabel and throws outside a group. */
export function MenuNote({ className, ...props }: ComponentProps<"div">) {
  return <div className={cn("px-2 py-1.5 text-xs text-muted-foreground", className)} {...props} />;
}
