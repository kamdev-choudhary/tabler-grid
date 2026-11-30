/**
 * Widths and sticky positions for header and body cells. Header, cells and pinned offsets must
 * all use the table's numeric sizes, or pinned columns drift.
 */
import type { CSSProperties } from "react";
import type { GridTableColumn } from "../core/features.ts";

export function columnStyle(column: GridTableColumn): CSSProperties {
  const size = column.getSize();
  const pinned = column.getIsPinned();
  return {
    width: size,
    minWidth: size,
    maxWidth: size,
    ...(pinned === "start" && {
      position: "sticky",
      insetInlineStart: column.getStart("start"),
      zIndex: 2,
    }),
    ...(pinned === "end" && {
      position: "sticky",
      insetInlineEnd: column.getAfter("end"),
      zIndex: 2,
    }),
  };
}

/**
 * Shadow on the edge between pinned and scrolling columns. Box shadows are physical, so the
 * right-to-left variants mirror them: a start-pinned column's edge is on its left in RTL.
 */
const START_EDGE =
  "shadow-[inset_-1px_0_0_var(--border),4px_0_6px_-4px_rgb(0_0_0/0.12)] rtl:shadow-[inset_1px_0_0_var(--border),-4px_0_6px_-4px_rgb(0_0_0/0.12)]";
const END_EDGE =
  "shadow-[inset_1px_0_0_var(--border),-4px_0_6px_-4px_rgb(0_0_0/0.12)] rtl:shadow-[inset_-1px_0_0_var(--border),4px_0_6px_-4px_rgb(0_0_0/0.12)]";

export function pinnedEdgeClass(column: GridTableColumn): string {
  const pinned = column.getIsPinned();
  if (!pinned) return "";
  const table = column.table;
  if (pinned === "start") {
    const last = table.getStartVisibleLeafColumns().at(-1);
    return last?.id === column.id ? START_EDGE : "";
  }
  const first = table.getEndVisibleLeafColumns()[0];
  return first?.id === column.id ? END_EDGE : "";
}

export const ALIGN_CLASS = {
  start: "justify-start text-start",
  center: "justify-center text-center",
  end: "justify-end text-end",
} as const;
