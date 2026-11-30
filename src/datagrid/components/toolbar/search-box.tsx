import { Button } from "../../../ui/button.tsx";
import { Tooltip } from "../../../ui/tooltip.tsx";
import { Icon } from "../../../icons/index.ts";
import { useState } from "react";
import { useGrid } from "../../core/context.ts";
import { useDebouncedCallback } from "../../hooks/use-debounced-callback.ts";

/**
 * Searches every searchable column. Starts as an icon; clicking it opens the input. It closes
 * again when it loses focus while empty (or on Escape), and stays open while a search is active.
 * Waits for a pause in typing before filtering.
 */
export function SearchBox() {
  const { grid, props } = useGrid();
  const committed = grid.state.search;
  const [draft, setDraft] = useState(committed);
  const [open, setOpen] = useState(Boolean(committed));
  const commit = useDebouncedCallback(
    (value: string) => grid.set("search", value),
    300,
  );

  // Follow outside changes (a saved view, "Clear filters and search").
  const [seen, setSeen] = useState(committed);
  if (seen !== committed) {
    setSeen(committed);
    setDraft(committed);
    if (committed) setOpen(true);
  }

  const clear = () => {
    setDraft("");
    grid.set("search", "");
  };

  if (!open)
    return (
      <Tooltip label="Search">
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className="text-muted-foreground hover:text-foreground aria-expanded:text-foreground"
          aria-label="Search rows"
          onClick={() => setOpen(true)}
        >
          <Icon name="search" aria-hidden="true" />
        </Button>
      </Tooltip>
    );

  return (
    <div className="relative w-56 animate-in fade-in-0 slide-in-from-right-2 duration-150">
      <Icon
        name="search"
        size={16}
        className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-muted-foreground"
        aria-hidden="true"
      />
      <input
        type="search"
        aria-label="Search rows"
        autoComplete="off"
        data-1p-ignore
        data-lpignore="true"
        placeholder={props.searchPlaceholder ?? "Search…"}
        // Opened by a click on the icon: the next thing is typing.
        // oxlint-disable-next-line jsx-a11y/no-autofocus
        autoFocus
        value={draft}
        onChange={(e) => {
          setDraft(e.target.value);
          commit(e.target.value);
        }}
        onKeyDown={(e) => {
          if (e.key !== "Escape") return;
          if (draft) clear();
          else setOpen(false);
        }}
        onBlur={(e) => {
          // Not when focus moves to the clear button inside.
          if (
            !draft &&
            !e.currentTarget.parentElement?.contains(e.relatedTarget)
          )
            setOpen(false);
        }}
        className="h-8 w-full rounded-md border border-input bg-background ps-9 pe-8 text-sm outline-none transition-[background-color,border-color,box-shadow] duration-200 ease-standard placeholder:text-muted-foreground hover:border-foreground/30 focus-visible:border-ring focus-visible:bg-card focus-visible:ring-3 focus-visible:ring-ring/25 [&::-webkit-search-cancel-button]:hidden"
      />
      {draft && (
        <button
          type="button"
          aria-label="Clear search"
          onClick={clear}
          className="absolute end-1.5 top-1/2 flex size-6 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground transition-colors duration-200 ease-standard hover:bg-foreground/8 hover:text-foreground active:bg-foreground/12"
        >
          <Icon name="x" />
        </button>
      )}
    </div>
  );
}
