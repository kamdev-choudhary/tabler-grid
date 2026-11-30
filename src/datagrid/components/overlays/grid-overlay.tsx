import { Button } from "../../../ui/button.tsx";
import { Skeleton } from "../../../ui/skeleton.tsx";
import {
  IconInbox,
  IconRefreshCw,
  IconSearch,
  IconTriangleAlert,
} from "../../../icons/glyphs.ts";
import type { IconComponent } from "../../../icons/create-icon.tsx";
import type { ReactNode } from "react";
import { cn } from "../../../cn.ts";
import { useGrid } from "../../core/context.ts";
import type { GridContextValue } from "../../core/use-data-grid.ts";
import { DETAIL_COLUMN, SELECT_COLUMN } from "../../core/features.ts";
import { columnAlign } from "../../core/format.ts";
import { ALIGN_CLASS, columnStyle, pinnedEdgeClass } from "../../utils/style.ts";

/** Which message the body shows instead of rows (also what DataGrid announces). */
export type GridOverlayKind = "loading" | "error" | "noMatch" | "empty";

export function overlayKind(grid: GridContextValue): GridOverlayKind {
  const { data, grid: state, props } = grid;
  if (data.isLoading) return "loading";
  if (data.error) return "error";
  const filtering =
    state.state.filters.items.length > 0 ||
    state.state.search !== "" ||
    Boolean(props.externalFilter?.active);
  return filtering ? "noMatch" : "empty";
}

/**
 * What the body shows instead of rows: first load, an error, no data, or no rows matching the
 * filters. One row with one cell spanning every column, so it's part of the grid's structure;
 * DataGrid's live region announces it. Stays in the visible part of the grid even when it's
 * scrolled sideways.
 */
export function GridOverlay({
  viewportWidth,
  columnCount,
}: {
  viewportWidth: number;
  columnCount: number;
}) {
  const gridValue = useGrid();
  const { data, grid, props, text } = gridValue;
  const kind = overlayKind(gridValue);

  if (kind === "loading")
    return (
      <div role="row" aria-rowindex={2}>
        <div role="gridcell" aria-colindex={1} aria-colspan={columnCount}>
          <span className="sr-only">{text.loading}</span>
          <LoadingRows />
        </div>
      </div>
    );

  let content: ReactNode = null;
  if (kind === "error")
    content = (
      <Message
        icon={IconTriangleAlert}
        tone="bg-destructive/10 text-destructive"
        title={text.errorTitle}
        detail={
          data.error instanceof Error
            ? data.error.message
            : text.errorDetail
        }
        action={
          // Only offer it when something can load again: the grid's own data source, or the app's onRefresh.
          (data.mode === "dataSource" || props.onRefresh) && (
            <TryAgain />
          )
        }
      />
    );
  else if (kind === "noMatch")
    content = (
      <Message
        icon={IconSearch}
        title={text.noMatchTitle}
        detail={text.noMatchDetail}
        action={
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              grid.set("filters", { ...grid.state.filters, items: [] });
              grid.set("search", "");
              props.externalFilter?.clear();
            }}
          >
            {text.clearFiltersAndSearch}
          </Button>
        }
      />
    );
  else
    content = (
      <Message
        icon={IconInbox}
        title={props.emptyTitle ?? text.emptyTitle}
        detail={props.emptyMessage}
        action={props.emptyAction}
      />
    );

  return (
    <div role="row" aria-rowindex={2}>
      <div
        role="gridcell"
        aria-colindex={1}
        aria-colspan={columnCount}
        className="sticky start-0 flex min-h-56 items-center justify-center p-8"
        style={{ width: viewportWidth || "100%" }}
      >
        {content}
      </div>
    </div>
  );
}

/** Placeholder bar widths (share of the cell), varied by row and column so it reads as text. */
const BAR_WIDTHS = ["70%", "45%", "85%", "55%", "35%", "65%"];
const LOADING_ROWS = 8;

/**
 * First load: placeholder rows in the grid's own columns (same widths, pinning and alignment as
 * the header and the rows that replace them), so nothing jumps when the data arrives.
 */
function LoadingRows() {
  const { rowHeight } = useGrid();
  return (
    <div aria-hidden="true">
      {Array.from({ length: LOADING_ROWS }, (_, r) => (
        <div key={r} className="flex border-b" style={{ height: rowHeight }}>
          <PlaceholderCells row={r} />
        </div>
      ))}
    </div>
  );
}

/**
 * One row's placeholder cells (also lazy mode's rows not loaded yet). `cellProps` gives each
 * cell its grid role and keyboard attributes when it's part of the grid's structure.
 */
export function PlaceholderCells({
  row,
  cellProps,
}: {
  row: number;
  cellProps?: (col: number) => object;
}) {
  const { table, byField } = useGrid();
  const columns = [
    ...table.getStartVisibleLeafColumns(),
    ...table.getCenterVisibleLeafColumns(),
    ...table.getEndVisibleLeafColumns(),
  ];
  return columns.map((column, c) => {
    const def = byField.get(column.id);
    const box = column.id === SELECT_COLUMN || column.id === DETAIL_COLUMN;
    // A column without a heading (e.g. a row's action menu) has nothing to stand in for.
    const empty = !box && def?.headerName === "";
    return (
      <div
        key={column.id}
        {...cellProps?.(c + 1)}
        style={columnStyle(column)}
        className={cn(
          "flex h-full shrink-0 items-center overflow-hidden px-4 outline-none focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:ring-inset",
          column.getIsPinned() && "bg-card",
          pinnedEdgeClass(column),
          box ? "justify-center px-0" : def && ALIGN_CLASS[columnAlign(def)],
        )}
      >
        {box ? (
          <Skeleton className="size-[1.125rem] rounded-[0.3rem]" />
        ) : (
          !empty && (
            <Skeleton
              className="h-3 rounded-full"
              style={{ width: BAR_WIDTHS[(row + c * 2) % BAR_WIDTHS.length] }}
            />
          )
        )}
      </div>
    );
  });
}

/** "Try again" after a load failed (loads what failed again). */
export function TryAgain({ small }: { small?: boolean }) {
  const { data, text } = useGrid();
  return (
    <Button
      size={small ? "xs" : "sm"}
      variant="outline"
      tabIndex={small ? -1 : undefined}
      onClick={data.refetch}
    >
      <IconRefreshCw aria-hidden="true" /> {text.tryAgain}
    </Button>
  );
}

function Message({
  icon: Glyph,
  tone = "bg-secondary text-secondary-foreground",
  title,
  detail,
  action,
}: {
  icon: IconComponent;
  tone?: string;
  title: string;
  detail?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex max-w-sm flex-col items-center gap-1 text-center animate-in fade-in zoom-in-95 duration-300 ease-emphasized motion-reduce:animate-none">
      <span
        className={cn(
          "mb-2 flex size-12 animate-in zoom-in-50 delay-100 duration-500 ease-emphasized fill-mode-both motion-reduce:animate-none items-center justify-center rounded-full",
          tone,
        )}
      >
        <Glyph size={22} aria-hidden="true" />
      </span>
      <p className="text-sm font-medium text-foreground">{title}</p>
      {detail && <p className="text-xs text-muted-foreground">{detail}</p>}
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}
