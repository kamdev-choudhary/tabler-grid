import { IconX } from "../icons/glyphs.ts";
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import { cn } from "../cn.ts";
import type { ComponentProps } from "react";

/**
 * A centred modal, for a short form that interrupts.
 *
 * The sheet is for working alongside a page — a long form, a record you are
 * reading against the list behind it. This is for the other case: three
 * questions that have to be answered before anything else happens, where
 * sliding in from the edge makes a decision look like a side panel.
 *
 * `confirm.tsx` keeps its own `AlertDialog`: a question with two answers is a
 * different component from a form, and it must not be dismissible by clicking
 * away.
 */
function Dialog(props: ComponentProps<typeof DialogPrimitive.Root>) {
  return <DialogPrimitive.Root {...props} />;
}

function DialogContent({
  className,
  children,
  showCloseButton = true,
  closeLabel = "Close",
  ...props
}: ComponentProps<typeof DialogPrimitive.Popup> & {
  showCloseButton?: boolean;
  /** Accessible name of the close button. */
  closeLabel?: string;
}) {
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Backdrop data-tablergrid="" className="fixed inset-0 z-50 bg-black/32 transition-opacity duration-200 ease-standard data-ending-style:opacity-0 data-starting-style:opacity-0 supports-backdrop-filter:backdrop-blur-sm" />

      <DialogPrimitive.Popup
        data-slot="dialog"
        data-tablergrid=""
        className={cn(
          "fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100svh-2rem)] w-[calc(100vw-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 flex-col rounded-xl border bg-card text-card-foreground shadow-pop ring-1 ring-foreground/5 dark:bg-popover",
          "transition-all duration-250 ease-emphasized data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0",
          className,
        )}
        {...props}
      >
        {children}

        {showCloseButton && (
          <DialogPrimitive.Close
            aria-label={closeLabel}
            className="absolute top-4 end-4 grid size-9 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-foreground/8 hover:text-foreground active:bg-foreground/12"
          >
            <IconX />
          </DialogPrimitive.Close>
        )}
      </DialogPrimitive.Popup>
    </DialogPrimitive.Portal>
  );
}

/**
 * A dialog that does not take the screen: no backdrop, nothing behind it goes
 * inert, and the caller positions it.
 *
 * For a surface that has to stay open while the console is still being used —
 * a call ringing in the corner of whatever page somebody is on. It is still a
 * real dialog, so it carries the role, the title and Escape handling that
 * hand-rolling one leaves out; it is only the modal half that is dropped.
 *
 * Focus stays where it was. This appears unasked, often mid-sentence, and
 * taking the caret out of somebody's message to announce itself is the one
 * thing a non-modal surface must not do.
 *
 * Give it a `DialogTitle` — `sr-only` if the design has no room for one.
 */
function DialogPanel({
  className,
  children,
  ...props
}: ComponentProps<typeof DialogPrimitive.Popup>) {
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Popup
        data-slot="dialog-panel"
        data-tablergrid=""
        initialFocus={false}
        className={cn(
          "z-50 overflow-hidden rounded-xl border bg-popover shadow-pop",
          "transition-all duration-150 data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0",
          className,
        )}
        {...props}
      >
        {children}
      </DialogPrimitive.Popup>
    </DialogPrimitive.Portal>
  );
}

function DialogHeader({ className, ...props }: ComponentProps<"div">) {
  return (
    <div className={cn("space-y-1.5 p-6 pb-3 pe-14", className)} {...props} />
  );
}

function DialogTitle({
  className,
  ...props
}: ComponentProps<typeof DialogPrimitive.Title>) {
  return (
    <DialogPrimitive.Title
      className={cn("text-xl font-semibold tracking-tight", className)}
      {...props}
    />
  );
}

function DialogDescription({
  className,
  ...props
}: ComponentProps<typeof DialogPrimitive.Description>) {
  return (
    <DialogPrimitive.Description
      className={cn("text-sm leading-relaxed text-muted-foreground", className)}
      {...props}
    />
  );
}

function DialogBody({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "min-h-0 flex-1 overflow-y-auto px-6 py-1",
        className,
      )}
      {...props}
    />
  );
}

function DialogFooter({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "flex flex-wrap items-center justify-end gap-2 p-6 pt-5",
        className,
      )}
      {...props}
    />
  );
}

const DialogClose = DialogPrimitive.Close;

export {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogTitle,
};
