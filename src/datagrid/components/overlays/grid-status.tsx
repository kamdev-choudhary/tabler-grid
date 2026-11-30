import { Button } from "../../../ui/button.tsx";
import { IconRefreshCw, IconTriangleAlert } from "../../../icons/glyphs.ts";
import { useState } from "react";
import { useGrid } from "../../core/context.ts";
import { overlayKind } from "./grid-overlay.tsx";

/** "Try again" is only offered when something can load again. */
const canRetry = (grid: ReturnType<typeof useGrid>) =>
  grid.data.mode === "dataSource" || Boolean(grid.props.onRefresh);

const errorDetail = (error: unknown, fallback: string) =>
  error instanceof Error && error.message ? error.message : fallback;

/**
 * Live regions that are always in the page, so screen readers announce what changes in them:
 * loading, no rows, no rows matching (politely), and load errors (as an alert). A region that
 * appears together with its message is often not announced at all. Only changes are announced.
 */
export function GridAnnouncer() {
  const grid = useGrid();
  const { data, table, props, text } = grid;
  const empty = table.getRowModel().rows.length === 0;
  const kind = overlayKind(grid);

  let status = "";
  if (empty && kind === "loading") status = text.loading;
  else if (empty && kind === "noMatch") status = `${text.noMatchTitle}. ${text.noMatchDetail}`;
  else if (empty && kind === "empty") status = props.emptyTitle ?? text.emptyTitle;

  const error = data.error
    ? `${empty ? text.errorTitle : text.refreshFailed} ${errorDetail(data.error, text.errorDetail)}`
    : "";

  // Announce changes only: what the grid shows when it first appears is read with the page,
  // and repeating it here would put the same words in the page twice.
  const [initial] = useState(() => ({ status, error }));
  const [changed, setChanged] = useState({ status: false, error: false });
  if (!changed.status && status !== initial.status) setChanged((c) => ({ ...c, status: true }));
  if (!changed.error && error !== initial.error) setChanged((c) => ({ ...c, error: true }));

  return (
    <>
      <div role="status" aria-live="polite" aria-atomic="true" className="sr-only">
        {changed.status ? status : ""}
      </div>
      <div role="alert" aria-atomic="true" className="sr-only">
        {changed.error ? error : ""}
      </div>
    </>
  );
}

/** Loading failed while earlier rows are still on screen: say so above them, with "Try again". */
export function ErrorBanner() {
  const grid = useGrid();
  const { data, table, text } = grid;
  if (!data.error || data.isLoading || table.getRowModel().rows.length === 0)
    return null;
  return (
    <div
      data-grid-error-banner=""
      className="flex flex-wrap items-center gap-2 border-b bg-destructive/10 px-3 py-2 text-[0.8125rem] text-destructive"
    >
      <IconTriangleAlert size={16} aria-hidden="true" />
      <span className="font-medium">{text.refreshFailed}</span>
      <span className="min-w-0 flex-1 truncate text-destructive/80">
        {errorDetail(data.error, text.errorDetail)}
      </span>
      {canRetry(grid) && (
        <Button size="sm" variant="outline" onClick={data.refetch}>
          <IconRefreshCw aria-hidden="true" /> {text.tryAgain}
        </Button>
      )}
    </div>
  );
}
