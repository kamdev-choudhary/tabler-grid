import { Button } from "../../../ui/button.tsx";
import { IconRefreshCw, IconTriangleAlert } from "../../../icons/glyphs.ts";
import type { CSSProperties, Ref } from "react";
import { useGrid } from "../../core/context.ts";
import { PlaceholderCells } from "../overlays/grid-overlay.tsx";

/**
 * Lazy mode: a row whose block isn't loaded yet (placeholder bars, busy), or whose block failed
 * to load. Same height and cells as a real row, so the keyboard can land on it and nothing jumps
 * when the rows arrive; nothing in it can be selected, edited or opened.
 *
 * A failed block shows "Couldn't load rows N–M" with Try again on its first row in view
 * (`failed` is that text); its other rows are blank (`failed` is "").
 */
export function PlaceholderRow({
  rowIndex,
  ariaRowIndex,
  activeCol,
  viewportWidth,
  failed,
  style,
  measureRef,
}: {
  rowIndex: number;
  ariaRowIndex: number;
  activeCol: number | null;
  viewportWidth: number;
  failed: string | null;
  style: CSSProperties;
  measureRef: Ref<HTMLDivElement>;
}) {
  const { data, rowHeight, text, table } = useGrid();
  const cell = (col: number) => ({
    role: "gridcell",
    tabIndex: activeCol === col ? 0 : -1,
    "aria-colindex": col,
    "data-row": rowIndex,
    "data-col": col,
  });
  return (
    <div ref={measureRef} data-index={rowIndex} style={style} className="absolute start-0 w-full">
      <div
        role="row"
        aria-rowindex={ariaRowIndex}
        aria-busy={failed === null || undefined}
        data-placeholder=""
        className="flex border-b"
        style={{ height: rowHeight }}
      >
        {failed === null ? (
          <PlaceholderCells row={rowIndex} cellProps={cell} />
        ) : (
          // One cell across the row; it stands in for whichever column the keyboard is on.
          <div
            {...cell(activeCol ?? 1)}
            aria-colindex={1}
            aria-colspan={table.getVisibleLeafColumns().length}
            className="sticky start-0 flex items-center gap-2 px-4 text-[0.8125rem] text-destructive outline-none focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:ring-inset"
            style={{ width: viewportWidth || "100%" }}
          >
            {failed && (
              <>
                <IconTriangleAlert size={16} aria-hidden="true" />
                <span className="truncate">{failed}</span>
                <Button size="xs" variant="outline" tabIndex={-1} onClick={data.refetch}>
                  <IconRefreshCw aria-hidden="true" /> {text.tryAgain}
                </Button>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
