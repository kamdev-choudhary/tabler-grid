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
import { formatCount } from "../../core/locale.ts";

/** Row counts and, in pages mode, rows-per-page and page navigation. */
export function GridFooter() {
  const {
    table,
    data,
    grid,
    infinite,
    serverSide,
    pageSizeOptions,
    selection,
  } = useGrid();
  const { pageIndex, pageSize } = grid.state.pagination;
  const total = serverSide ? data.rowCount : table.getRowCount();
  const filteredOut =
    !serverSide &&
    data.totalCount !== null &&
    data.totalCount !== data.rowCount;

  // The server stops counting at GRID_COUNT_LIMIT: "10,000+".
  const totalLabel = `${formatCount(total)}${data.rowCountCapped ? "+" : ""}`;

  let summary: string;
  if (infinite)
    summary = serverSide
      ? `${formatCount(data.rows.length)} of ${totalLabel} rows loaded`
      : `${formatCount(total)} rows`;
  else if (total === 0) summary = "No rows";
  else {
    const from = pageIndex * pageSize + 1;
    const to = Math.min(total, (pageIndex + 1) * pageSize);
    summary = `${formatCount(from)}–${formatCount(to)} of ${totalLabel}`;
  }

  const pageCount = Math.max(1, table.getPageCount());

  return (
    <div className="flex min-h-12 flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t px-4 py-2 text-[0.8125rem] text-muted-foreground">
      <p aria-live="polite" className="flex items-center gap-2">
        <span className="tabular-nums">{summary}</span>
        {filteredOut && (
          <span className="tabular-nums">
            (filtered from {formatCount(data.totalCount ?? 0)})
          </span>
        )}
        {selection.ids.length > 0 && (
          <span className="text-foreground tabular-nums">
            · {formatCount(selection.ids.length)} selected
          </span>
        )}
        {data.isFetchingNextPage && (
          <span className="flex items-center gap-1">
            <IconLoaderCircle
              size={14}
              className="animate-spin"
              aria-hidden="true"
            />
            Loading more…
          </span>
        )}
      </p>

      {!infinite && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <div className="flex items-center gap-2">
            Rows per page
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
                aria-label="Rows per page"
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
            Page {formatCount(pageIndex + 1)} of {formatCount(pageCount)}
          </span>
          <nav aria-label="Pages" className="flex items-center gap-0.5">
            <PageButton
              label="First page"
              icon={IconChevronsLeft}
              disabled={!table.getCanPreviousPage()}
              onClick={() => table.firstPage()}
            />
            <PageButton
              label="Previous page"
              icon={IconChevronLeft}
              disabled={!table.getCanPreviousPage()}
              onClick={() => table.previousPage()}
            />
            <PageButton
              label="Next page"
              icon={IconChevronRight}
              disabled={!table.getCanNextPage()}
              onClick={() => table.nextPage()}
            />
            <PageButton
              label="Last page"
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
      <Glyph />
    </Button>
  );
}
