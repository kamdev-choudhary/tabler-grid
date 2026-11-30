import { Button } from "../../../ui/button.tsx";
import { Tooltip } from "../../../ui/tooltip.tsx";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../../../ui/dialog.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "../../../ui/dropdown-menu.tsx";
import { Input } from "../../../ui/input.tsx";
import { Label } from "../../../ui/label.tsx";
import { MenuNote } from "./menu-note.tsx";
import {
  IconBookmark,
  IconRotateCcw,
  IconSave,
  IconTrash2,
} from "../../../icons/glyphs.ts";
import { useState } from "react";
import { useGrid } from "../../core/context.ts";

/** Save the current filters, sort, columns and grouping under a name; switch between them. */
export function ViewsMenu() {
  const { views, grid } = useGrid();
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState("");
  const changed = Object.keys(grid.diff()).length > 0;

  const save = () => {
    const trimmed = name.trim();
    if (!trimmed) return;
    views.save(trimmed, grid.diff());
    setNaming(false);
    setName("");
  };

  return (
    <>
      <DropdownMenu>
        <Tooltip label="Saved views">
          <DropdownMenuTrigger
            render={
              <Button
                variant="ghost"
                size="icon-sm"
                className="text-muted-foreground hover:text-foreground aria-expanded:text-foreground"
                aria-label="Saved views"
              />
            }
          >
            <IconBookmark aria-hidden="true" />
          </DropdownMenuTrigger>
        </Tooltip>
        <DropdownMenuContent align="end" className="w-60">
          <MenuNote className="text-xs font-normal text-muted-foreground">
            Saved in this browser
          </MenuNote>
          {views.views.length === 0 && (
            <p className="px-2 py-1.5 text-sm text-muted-foreground">
              No saved views yet.
            </p>
          )}
          {views.views.map((view) => (
            <DropdownMenuItem
              key={view.id}
              onClick={() => grid.apply(view.state)}
              className="justify-between"
            >
              <span className="truncate">{view.name}</span>
              <button
                type="button"
                aria-label={`Delete view ${view.name}`}
                onClick={(e) => {
                  e.stopPropagation();
                  e.preventDefault();
                  views.remove(view.id);
                }}
                className="flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors duration-200 ease-standard hover:bg-destructive/10 hover:text-destructive"
              >
                <IconTrash2 />
              </button>
            </DropdownMenuItem>
          ))}
          <DropdownMenuSeparator />
          <DropdownMenuItem disabled={!changed} onClick={() => setNaming(true)}>
            <IconSave /> Save current view…
          </DropdownMenuItem>
          <DropdownMenuItem disabled={!changed} onClick={() => grid.reset()}>
            <IconRotateCcw /> Reset to default
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={naming} onOpenChange={setNaming}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Save view</DialogTitle>
            <DialogDescription>
              Keeps the filters, search, sort, columns and grouping you have
              now. Saving with an existing name replaces that view.
            </DialogDescription>
          </DialogHeader>
          <DialogBody>
          <form
            id="grid-save-view"
            onSubmit={(e) => {
              e.preventDefault();
              save();
            }}
            className="space-y-2"
          >
            <Label htmlFor="grid-view-name">Name</Label>
            <Input
              id="grid-view-name"
              autoFocus
              maxLength={60}
              placeholder="e.g. Failed this week"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </form>
          </DialogBody>
          <DialogFooter>
            <Button variant="outline" onClick={() => setNaming(false)}>
              Cancel
            </Button>
            <Button type="submit" form="grid-save-view" disabled={!name.trim()}>
              Save view
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
