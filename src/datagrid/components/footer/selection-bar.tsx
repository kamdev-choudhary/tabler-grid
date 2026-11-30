import { Button } from "../../../ui/button.tsx";
import {
  IconX,
} from "../../../icons/glyphs.ts";
import { useGrid } from "../../core/context.ts";
import { formatCount, gridLocale } from "../../core/locale.ts";

/** Shown while rows are selected: how many, the app's bulk actions, and clear. */
export function SelectionBar() {
  const grid = useGrid();
  const { selection, props, canSelectAll, selectAll, data, text } = grid;
  const locale = gridLocale(grid);
  if (selection.ids.length === 0 && !selection.allMatching) return null;

  return (
    <section
      aria-label={text.selectedRows}
      className="flex min-h-12 flex-wrap items-center gap-2 border-b bg-secondary px-3 py-1.5 text-sm text-secondary-foreground motion-safe:animate-in motion-safe:fade-in"
    >
      <span className="ps-1 pe-1 font-medium tabular-nums">
        {text.selectionCount(
          selection.matchingCount,
          formatCount(selection.matchingCount, locale),
          selection.allMatching,
        )}
      </span>
      {canSelectAll && (
        <Button
          variant="ghost"
          size="sm"
          className="hover:bg-secondary-foreground/8 active:bg-secondary-foreground/12"
          onClick={selectAll}
        >
          {text.selectAllMatching(data.rowCount, formatCount(data.rowCount, locale))}
        </Button>
      )}
      <Button
        variant="ghost"
        size="sm"
        className="hover:bg-secondary-foreground/8 active:bg-secondary-foreground/12"
        onClick={selection.clear}
      >
        <IconX aria-hidden="true" /> {text.clearSelection}
      </Button>
      {props.bulkActions && (
        <div className="ms-auto flex flex-wrap items-center gap-2">
          {props.bulkActions(selection)}
        </div>
      )}
    </section>
  );
}
