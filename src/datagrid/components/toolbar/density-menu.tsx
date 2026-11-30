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

const LABELS: Record<GridDensity, string> = {
  compact: "Compact",
  standard: "Standard",
  comfortable: "Comfortable",
};

/** Row height: compact, standard or comfortable. */
export function DensityMenu() {
  const { grid } = useGrid();
  return (
    <DropdownMenu>
      <Tooltip label="Row density">
        <DropdownMenuTrigger
          render={
            <Button
              variant="ghost"
              size="icon-sm"
              className="text-muted-foreground hover:text-foreground aria-expanded:text-foreground"
              aria-label={`Row density: ${LABELS[grid.state.density]}`}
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
          {(Object.keys(LABELS) as GridDensity[]).map((d) => (
            <DropdownMenuRadioItem key={d} value={d} closeOnClick>
              {LABELS[d]}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
