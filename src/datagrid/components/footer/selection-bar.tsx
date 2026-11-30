import { Button } from "../../../ui/button.tsx";
import { Icon } from "../../../icons/index.ts";
import { useGrid } from "../../core/context.ts";
import { formatCount } from "../../core/locale.ts";

/** Shown while rows are selected: how many, the app's bulk actions, and clear. */
export function SelectionBar() {
  const { selection, props, canSelectAll, selectAll, data } = useGrid();
  if (selection.ids.length === 0 && !selection.allMatching) return null;

  return (
    <section
      aria-label="Selected rows"
      className="flex min-h-12 flex-wrap items-center gap-2 border-b bg-secondary px-3 py-1.5 text-sm text-secondary-foreground motion-safe:animate-in motion-safe:fade-in"
    >
      <span className="ps-1 pe-1 font-medium tabular-nums">
        {selection.allMatching && "All "}
        {formatCount(selection.matchingCount)} selected
      </span>
      {canSelectAll && (
        <Button
          variant="ghost"
          size="sm"
          className="hover:bg-secondary-foreground/8 active:bg-secondary-foreground/12"
          onClick={selectAll}
        >
          Select all {formatCount(data.rowCount)}
        </Button>
      )}
      <Button
        variant="ghost"
        size="sm"
        className="hover:bg-secondary-foreground/8 active:bg-secondary-foreground/12"
        onClick={selection.clear}
      >
        <Icon name="x" aria-hidden="true" /> Clear
      </Button>
      {props.bulkActions && (
        <div className="ms-auto flex flex-wrap items-center gap-2">
          {props.bulkActions(selection)}
        </div>
      )}
    </section>
  );
}
