import type { GridTable } from "../core/features.ts";

/** Moves column `id` to where `targetId` is, returning the full new column order. */
export function moveColumn(
  table: GridTable,
  current: string[],
  id: string,
  targetId: string,
): string[] {
  const all = table.getAllLeafColumns().map((c) => c.id);
  // Columns missing from the saved order keep their definition position at the end.
  const order = [
    ...current.filter((c) => all.includes(c)),
    ...all.filter((c) => !current.includes(c)),
  ];
  const from = order.indexOf(id);
  const to = order.indexOf(targetId);
  if (from === -1 || to === -1 || from === to) return order;
  order.splice(from, 1);
  order.splice(to, 0, id);
  return order;
}
