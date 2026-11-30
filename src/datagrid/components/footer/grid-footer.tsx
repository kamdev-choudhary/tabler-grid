import { Button } from "../../../ui/button.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../../../ui/select.tsx";
import {
  IconChevronLeft,
  IconChevronRight,
  IconChevronsLeft,
  IconChevronsRight,
  IconLoaderCircle,
} from "../../../icons/glyphs.ts";
import type { IconComponent } from "../../../icons/create-icon.tsx";
import { useGrid } from "../../core/context.ts";
import { formatCount as formatCountIn, gridLocale } from "../../core/locale.ts";

/** Row counts and, in pages mode, rows-per-page and page navigation. */
export function GridFooter() {
  const gridValue = useGrid();
  const {
    table,
    data,
    grid,
    infinite,
    serverSide,
    pageSizeOptions,
    selection,
    text,
  } = gridValue;
  const locale = gridLocale(gridValue);
  const formatCount = (n: number) => formatCountIn(n, locale);
  const { pageIndex, pageSize } = grid.state.pagination;
  const total = serverSide ? data.rowCount : table.getRowCount();
  const filteredOut =
    !serverSide &&
    data.totalCount !== null &&
    data.totalCount !== data.rowCount;

  // The server stops counting at GRID_COUNT_LIMIT: "10,000+".
  const totalLabel = `${formatCount(total)}${data.rowCountCapped ? "+" : ""}`;

  let summary: string;
  // Lazy: the scrollbar already covers every row, so the total is what matters.
  if (data.lazy) summary = text.rowCount(total, totalLabel);
  else if (infinite)
    summary = serverSide
      ? text.rowsLoaded(data.rows.length, total, formatCount(data.rows.length), totalLabel)
      : text.rowCount(total, formatCount(total));
  else if (total === 0) summary = text.noRows;
  else {
    const from = pageIndex * pageSize + 1;
    const to = Math.min(total, (pageIndex + 1) * pageSize);
    summary = text.paginationRange(formatCount(from), formatCount(to), totalLabel);
  }

  const pageCount = Math.max(1, table.getPageCount());

  return (
    <div className="flex min-h-12 flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t px-4 py-2 text-[0.8125rem] text-muted-foreground">
      <p aria-live="polite" className="flex items-center gap-2">
        <span className="tabular-nums">{summary}</span>
        {filteredOut && (
          <span className="tabular-nums">
            {text.filteredFrom(formatCount(data.totalCount ?? 0))}
          </span>
        )}
        {selection.ids.length > 0 && (
          <span className="text-foreground tabular-nums">
            {text.footerSelected(selection.ids.length, formatCount(selection.ids.length))}
          </span>
        )}
        {data.isFetchingNextPage && (
          <span className="flex items-center gap-1">
            <IconLoaderCircle
              size={14}
              className="animate-spin"
              aria-hidden="true"
            />
            {text.loadingMore}
          </span>
        )}
      </p>

      {!infinite && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <div className="flex items-center gap-2">
            {text.rowsPerPage}
            <Select
              items={pageSizeOptions.map((size) => ({
                value: String(size),
                label: String(size),
              }))}
              value={String(pageSize)}
              onValueChange={(v) => {
                if (v !== null)
                  grid.set("pagination", { pageIndex: 0, pageSize: Number(v) });
              }}
            >
              <SelectTrigger
                size="sm"
                className="w-20"
                aria-label={text.rowsPerPage}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {pageSizeOptions.map((size) => (
                  <SelectItem key={size} value={String(size)}>
                    {size}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <span className="tabular-nums">
            {text.pageOf(formatCount(pageIndex + 1), formatCount(pageCount))}
          </span>
          <nav aria-label={text.pages} className="flex items-center gap-0.5">
            <PageButton
              label={text.firstPage}
              icon={IconChevronsLeft}
              disabled={!table.getCanPreviousPage()}
              onClick={() => table.firstPage()}
            />
            <PageButton
              label={text.previousPage}
              icon={IconChevronLeft}
              disabled={!table.getCanPreviousPage()}
              onClick={() => table.previousPage()}
            />
            <PageButton
              label={text.nextPage}
              icon={IconChevronRight}
              disabled={!table.getCanNextPage()}
              onClick={() => table.nextPage()}
            />
            <PageButton
              label={text.lastPage}
              icon={IconChevronsRight}
              disabled={!table.getCanNextPage()}
              onClick={() => table.lastPage()}
            />
          </nav>
        </div>
      )}
    </div>
  );
}

function PageButton({
  label,
  icon: Glyph,
  disabled,
  onClick,
}: {
  label: string;
  icon: IconComponent;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <Button
      variant="ghost"
      size="icon-sm"
      className="text-muted-foreground hover:text-foreground"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
    >
      {/* First/previous/next/last point the reading direction. */}
      <Glyph className="rtl:-scale-x-100" />
    </Button>
  );
}
