import { Button } from "../../../ui/button.tsx";
import { Tooltip } from "../../../ui/tooltip.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "../../../ui/dropdown-menu.tsx";
import {
  IconRows3,
} from "../../../icons/glyphs.ts";
import { useGrid } from "../../core/context.ts";
import type { GridDensity } from "../../types/grid.ts";

const DENSITIES: GridDensity[] = ["compact", "standard", "comfortable"];

/** Row height: compact, standard or comfortable. */
export function DensityMenu() {
  const { grid, text } = useGrid();
  const LABELS: Record<GridDensity, string> = {
    compact: text.densityCompact,
    standard: text.densityStandard,
    comfortable: text.densityComfortable,
  };
  return (
    <DropdownMenu>
      <Tooltip label={text.density}>
        <DropdownMenuTrigger
          render={
            <Button
              variant="ghost"
              size="icon-sm"
              className="text-muted-foreground hover:text-foreground aria-expanded:text-foreground"
              aria-label={text.densityCurrent(LABELS[grid.state.density])}
            />
          }
        >
          <IconRows3 />
        </DropdownMenuTrigger>
      </Tooltip>
      <DropdownMenuContent align="end" className="min-w-44">
        <DropdownMenuRadioGroup
          value={grid.state.density}
          onValueChange={(v) => grid.set("density", v as GridDensity)}
        >
          {DENSITIES.map((d) => (
            <DropdownMenuRadioItem key={d} value={d} closeOnClick>
              {LABELS[d]}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
