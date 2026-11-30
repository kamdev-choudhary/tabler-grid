import { useGrid } from "../../core/context.ts";
import { HeaderCell } from "./header-cell.tsx";

/** The column headers: start-pinned, scrolling, then end-pinned. Sticks to the top. */
export function HeaderRow() {
  const { table } = useGrid();
  const headers = [
    ...table.getStartLeafHeaders(),
    ...table.getCenterLeafHeaders(),
    ...table.getEndLeafHeaders(),
  ];
  return (
    <div role="rowgroup" className="sticky top-0 z-20">
      <div
        role="row"
        aria-rowindex={1}
        className="flex h-10 border-b bg-card"
      >
        {headers.map((header, i) => (
          <HeaderCell key={header.id} header={header} colIndex={i + 1} />
        ))}
      </div>
    </div>
  );
}
