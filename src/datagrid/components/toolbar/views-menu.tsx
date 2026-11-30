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
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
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
import { useId, useState } from "react";
import { useGrid } from "../../core/context.ts";

/** Save the current filters, sort, columns and grouping under a name; switch between them. */
export function ViewsMenu() {
  const { views, grid, text } = useGrid();
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState("");
  // Unique per grid: two grids with saved views on one page mustn't share ids.
  const formId = useId();
  const inputId = useId();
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
        <Tooltip label={text.savedViews}>
          <DropdownMenuTrigger
            render={
              <Button
                variant="ghost"
                size="icon-sm"
                className="text-muted-foreground hover:text-foreground aria-expanded:text-foreground"
                aria-label={text.savedViews}
              />
            }
          >
            <IconBookmark aria-hidden="true" />
          </DropdownMenuTrigger>
        </Tooltip>
        <DropdownMenuContent align="end" className="w-60">
          <MenuNote className="text-xs font-normal text-muted-foreground">
            {text.savedViewsNote}
          </MenuNote>
          {views.views.length === 0 && (
            <p className="px-2 py-1.5 text-sm text-muted-foreground">
              {text.noSavedViews}
            </p>
          )}
          {views.views.map((view) => (
            <DropdownMenuItem key={view.id} onClick={() => grid.apply(view.state)}>
              <span className="truncate">{view.name}</span>
            </DropdownMenuItem>
          ))}
          <DropdownMenuSeparator />
          {/* Deleting is its own submenu of items: a button inside a menu item can't be reached by keyboard. */}
          {views.views.length > 0 && (
            <DropdownMenuSub>
              <DropdownMenuSubTrigger>
                <IconTrash2 /> {text.deleteViews}
              </DropdownMenuSubTrigger>
              <DropdownMenuSubContent className="w-56">
                {views.views.map((view) => (
                  <DropdownMenuItem
                    key={view.id}
                    variant="destructive"
                    aria-label={text.deleteView(view.name)}
                    onClick={() => views.remove(view.id)}
                  >
                    <span className="truncate">{view.name}</span>
                  </DropdownMenuItem>
                ))}
              </DropdownMenuSubContent>
            </DropdownMenuSub>
          )}
          <DropdownMenuItem disabled={!changed} onClick={() => setNaming(true)}>
            <IconSave /> {text.saveCurrentView}
          </DropdownMenuItem>
          <DropdownMenuItem disabled={!changed} onClick={() => grid.reset()}>
            <IconRotateCcw /> {text.resetToDefault}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={naming} onOpenChange={setNaming}>
        <DialogContent className="sm:max-w-sm" closeLabel={text.close}>
          <DialogHeader>
            <DialogTitle>{text.saveViewTitle}</DialogTitle>
            <DialogDescription>{text.saveViewDescription}</DialogDescription>
          </DialogHeader>
          <DialogBody>
          <form
            id={formId}
            onSubmit={(e) => {
              e.preventDefault();
              save();
            }}
            className="space-y-2"
          >
            <Label htmlFor={inputId}>{text.viewName}</Label>
            <Input
              id={inputId}
              autoFocus
              maxLength={60}
              placeholder={text.viewNamePlaceholder}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </form>
          </DialogBody>
          <DialogFooter>
            <Button variant="outline" onClick={() => setNaming(false)}>
              {text.cancel}
            </Button>
            <Button type="submit" form={formId} disabled={!name.trim()}>
              {text.saveView}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
