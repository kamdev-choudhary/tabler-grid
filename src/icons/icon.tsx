import type { ComponentProps } from "react";
import { cn } from "../cn.ts";
import { ICONS, type IconName } from "./registry.ts";

/**
 * The svg's own `stroke`, `width` and `height` are dropped: they are strings
 * on an `<svg>` and numbers here, and a glyph is asked for its `size` rather
 * than for two matching dimensions.
 */
type SvgProps = Omit<
  ComponentProps<"svg">,
  "name" | "ref" | "stroke" | "width" | "height"
>;

export type IconProps = SvgProps & {
  name: IconName;
  size?: number;
  /** Line weight. Named for what it is, not for the attribute it becomes. */
  stroke?: number;
};

/**
 * One glyph, asked for by name.
 *
 * Nothing outside `./registry.ts` imports the icon library, so swapping sets —
 * or renaming a glyph — is one file rather than a hundred and sixty. It also
 * makes an icon a value a screen can hold: a sidebar row, a status map or a
 * column definition carries `"phone-call"`, which is a string that survives
 * JSON, rather than a React component that does not.
 */
export function Icon({
  name,
  size = 20,
  stroke = 1.8,
  className,
  ...rest
}: IconProps) {
  const Glyph = ICONS[name];

  return (
    <Glyph
      size={size}
      // What the library calls it. The prop above is named for the reader.
      strokeWidth={stroke}
      // A glyph in a flex row must never be the thing that gives way.
      className={cn("shrink-0", className)}
      {...rest}
    />
  );
}
