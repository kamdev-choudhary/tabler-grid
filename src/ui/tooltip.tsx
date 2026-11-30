
import { Tooltip as TooltipPrimitive } from "@base-ui/react/tooltip"
import type { ReactElement, ReactNode } from "react"
import { cn } from "../cn.ts"

/**
 * Shares one delay across the app.
 *
 * 150ms is long enough that crossing a row of icons does not flash four
 * tooltips, and short enough that stopping on one feels like it was already
 * there. Nothing waits to close. `timeout` is the grace period in which the
 * next tooltip opens instantly, so reading down a collapsed sidebar is one
 * continuous motion rather than a wait per item.
 */
function TooltipProvider({ ...props }: TooltipPrimitive.Provider.Props) {
  return (
    <TooltipPrimitive.Provider
      delay={150}
      closeDelay={0}
      timeout={700}
      {...props}
    />
  )
}

/**
 * A label for something that only shows an icon.
 *
 * Not a place for anything that has to be read: it is hover and keyboard only,
 * never appears on touch, and goes on the next move. Whatever is in here
 * belongs on the control's `aria-label` too — that is what a screen reader
 * gets, and this is what everyone else gets.
 */
function Tooltip({
  label,
  shortcut,
  side = "top",
  sideOffset = 8,
  children,
  hidden = false,
}: {
  label: ReactNode
  /** A key to show dimmed beside the label, like ⌘K. */
  shortcut?: string
  side?: TooltipPrimitive.Positioner.Props["side"]
  sideOffset?: number
  /**
   * The control itself. It becomes the trigger rather than being wrapped in
   * one, so a tooltip on a button does not put a button inside a button.
   */
  children: ReactElement
  /** Skips the tooltip entirely — a sidebar that is open already says it. */
  hidden?: boolean
}) {
  if (hidden) return children

  return (
    <TooltipPrimitive.Root>
      <TooltipPrimitive.Trigger data-slot="tooltip-trigger" render={children} />

      <TooltipPrimitive.Portal>
        <TooltipPrimitive.Positioner
          className="isolate z-50 outline-none"
          side={side}
          sideOffset={sideOffset}
        >
          <TooltipPrimitive.Popup
            data-slot="tooltip"
            data-tablergrid=""
            className={cn(
              "z-50 flex max-w-56 origin-(--transform-origin) items-center gap-1.5 rounded-lg bg-foreground px-2.5 py-1.5 text-xs leading-snug font-medium text-background shadow-pop duration-150 outline-none",
              // Comes out of the side it is anchored to, so it reads as
              // belonging to the control rather than appearing over it.
              "data-[side=bottom]:slide-in-from-top-1 data-[side=left]:slide-in-from-right-1 data-[side=right]:slide-in-from-left-1 data-[side=top]:slide-in-from-bottom-1",
              "data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95",
              "data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95",
            )}
          >
            {label}

            {shortcut && (
              <kbd className="rounded border border-background/25 px-1 font-sans text-[10px] text-background/70">
                {shortcut}
              </kbd>
            )}

            <TooltipPrimitive.Arrow className="data-[side=bottom]:top-[-6px] data-[side=left]:right-[-9px] data-[side=right]:left-[-9px] data-[side=top]:bottom-[-6px] data-[side=left]:rotate-90 data-[side=right]:-rotate-90 data-[side=top]:rotate-180">
              <svg width="12" height="7" viewBox="0 0 12 7" fill="none">
                <path d="M6 0 12 7H0z" className="fill-foreground" />
              </svg>
            </TooltipPrimitive.Arrow>
          </TooltipPrimitive.Popup>
        </TooltipPrimitive.Positioner>
      </TooltipPrimitive.Portal>
    </TooltipPrimitive.Root>
  )
}

export { Tooltip, TooltipProvider }
