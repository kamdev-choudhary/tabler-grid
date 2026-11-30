/** The last page that still has rows, if the list shrank under the current one; pure so it can be tested without a grid. */
export function clampedPageIndex(
  pageIndex: number,
  pageSize: number,
  rowCount: number,
): number {
  if (pageSize <= 0) return pageIndex;
  const lastPage = Math.max(0, Math.ceil(rowCount / pageSize) - 1);
  return Math.min(pageIndex, lastPage);
}
