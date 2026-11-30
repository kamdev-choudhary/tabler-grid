import { createElement, type ComponentProps, type ReactElement } from "react";
import { cn } from "../cn.ts";

type IconNode = [tag: string, attrs: Record<string, string>][];

/**
 * The svg's own `stroke`, `width` and `height` are dropped: a glyph is asked for its
 * `size` rather than two matching dimensions, and `stroke` is the line weight.
 */
export type IconProps = Omit<ComponentProps<"svg">, "stroke" | "width" | "height"> & {
  /** Width and height in px. Default 20. */
  size?: number | string;
  /** Line weight. Default 1.8. */
  stroke?: number | string;
  /** Alias of `stroke`, for drop-in use where lucide/tabler props are expected. */
  strokeWidth?: number | string;
};

export type IconComponent = ((props: IconProps) => ReactElement) & { displayName?: string };

/** Builds one outline icon component from its SVG child nodes. */
export function createIcon(displayName: string, node: IconNode): IconComponent {
  const Icon: IconComponent = ({ size = 20, stroke, strokeWidth, className, children, ...rest }) =>
    createElement(
      "svg",
      {
        xmlns: "http://www.w3.org/2000/svg",
        width: size,
        height: size,
        viewBox: "0 0 24 24",
        fill: "none",
        stroke: "currentColor",
        strokeWidth: stroke ?? strokeWidth ?? 1.8,
        strokeLinecap: "round",
        strokeLinejoin: "round",
        // A labelled icon is an image with a name; an unlabelled one is decoration.
        "aria-hidden": rest["aria-label"] ? undefined : true,
        role: rest["aria-label"] ? "img" : undefined,
        className: cn("shrink-0", className),
        ...rest,
      },
      ...node.map(([tag, attrs], i) => createElement(tag, { key: i, ...attrs })),
      children,
    );
  Icon.displayName = displayName;
  return Icon;
}
