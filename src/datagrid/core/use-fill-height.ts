import { useLayoutEffect, useState, type RefObject } from "react";

/**
 * Space kept below the grid, matching the page's bottom padding. An app frame with more space
 * under the page (an inset panel) sets `--page-bottom-gap` in px on an ancestor.
 */
const BOTTOM_GAP = 16;
/** Never smaller than this, so a short window still shows a few rows (the page scrolls). */
const MIN_HEIGHT = 280;

/**
 * For `height="fill"`: the scrolling area's height so the whole grid (footer included) ends at the
 * bottom of the window. Measured from where the grid actually starts, so it stays right whatever
 * sits above it (header, page title, tabs, a description that wraps), and recomputed when the
 * window or anything around the grid changes size.
 */
export function useFillHeight(
  enabled: boolean,
  sectionRef: RefObject<HTMLElement | null>,
  scrollRef: RefObject<HTMLElement | null>,
): number | undefined {
  const [height, setHeight] = useState<number>();

  useLayoutEffect(() => {
    const section = sectionRef.current;
    const scroller = scrollRef.current;
    if (!enabled || !section || !scroller) return;

    const pending = { frame: 0 };
    const measure = () => {
      cancelAnimationFrame(pending.frame);
      pending.frame = requestAnimationFrame(() => {
        // Positions in the document, so a page that's scrolled a little still measures the same.
        const top = scroller.getBoundingClientRect().top + window.scrollY;
        // Everything in the grid below the scrolling area: summary row, footer, border.
        const below =
          section.getBoundingClientRect().bottom -
          scroller.getBoundingClientRect().bottom;
        const gap =
          Number.parseFloat(
            getComputedStyle(section).getPropertyValue("--page-bottom-gap"),
          ) || BOTTOM_GAP;
        const next = Math.max(
          MIN_HEIGHT,
          Math.floor(window.innerHeight - top - below - gap),
        );
        setHeight((current) => (current === next ? current : next));
      });
    };

    measure();
    window.addEventListener("resize", measure);
    // Content above the grid (or the grid's own toolbar/footer) changing size moves it.
    const observer = new ResizeObserver(measure);
    observer.observe(document.body);
    observer.observe(section);
    return () => {
      cancelAnimationFrame(pending.frame);
      window.removeEventListener("resize", measure);
      observer.disconnect();
    };
  }, [enabled, sectionRef, scrollRef]);

  return height;
}
