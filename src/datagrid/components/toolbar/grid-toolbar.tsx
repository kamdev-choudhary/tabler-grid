import { Button } from "../../../ui/button.tsx";
import { Tooltip } from "../../../ui/tooltip.tsx";
import {
  IconLoaderCircle,
  IconRefreshCw,
} from "../../../icons/glyphs.ts";
import { useState } from "react";
import { useGrid } from "../../core/context.ts";
import { FilterPanel } from "../filters/filter-panel.tsx";
import { ColumnsMenu } from "./columns-menu.tsx";
import { DensityMenu } from "./density-menu.tsx";
import { ExportMenu } from "./export-menu.tsx";
import { SearchBox } from "./search-box.tsx";
import { ViewsMenu } from "./views-menu.tsx";

/**
 * The page's own controls (toolbarActions) on the start side; the grid's search, filters,
 * columns, density, export and views as icon buttons on the end, after refresh when the page
 * passes onRefresh.
 */
export function GridToolbar({
  filtersOpen,
  onFiltersOpenChange,
}: {
  filtersOpen: boolean;
  onFiltersOpenChange: (open: boolean) => void;
}) {
  const { flags, props, data, text } = useGrid();
  return (
    <div className="flex min-h-12 flex-wrap items-center gap-2 border-b px-3 py-2">
      {props.toolbarActions}
      {!props.onRefresh && data.isFetching && !data.isLoading && (
        <IconLoaderCircle
          size={16}
          className="animate-spin text-muted-foreground"
          aria-label={text.loading}
        />
      )}
      <div className="ms-auto flex items-center gap-0.5">
        {props.onRefresh && (
          <RefreshButton
            onRefresh={props.onRefresh}
            busy={data.isFetching && !data.isLoading}
          />
        )}
        {flags.search && <SearchBox />}
        {flags.filters && (
          <FilterPanel open={filtersOpen} onOpenChange={onFiltersOpenChange} />
        )}
        <ColumnsMenu />
        {flags.density && <DensityMenu />}
        {flags.export && <ExportMenu />}
        {flags.views && <ViewsMenu />}
      </div>
    </div>
  );
}

/** Calls onRefresh; spins while its promise is pending or the grid is fetching. */
function RefreshButton({
  onRefresh,
  busy,
}: {
  onRefresh: () => unknown;
  busy: boolean;
}) {
  const { text } = useGrid();
  const [pending, setPending] = useState(false);
  const spinning = pending || busy;
  async function refresh() {
    setPending(true);
    try {
      await onRefresh();
    } finally {
      setPending(false);
    }
  }
  return (
    <Tooltip label={text.refresh}>
      <Button
        variant="ghost"
        size="icon-sm"
        className="text-muted-foreground hover:text-foreground"
        aria-label={spinning ? text.refreshing : text.refresh}
        disabled={pending}
        onClick={() => void refresh()}
      >
        <IconRefreshCw
          className={spinning ? "animate-spin" : undefined}
        />
      </Button>
    </Tooltip>
  );
}
