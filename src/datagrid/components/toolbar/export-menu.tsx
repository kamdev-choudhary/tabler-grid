import { Button } from "../../../ui/button.tsx";
import { Tooltip } from "../../../ui/tooltip.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "../../../ui/dropdown-menu.tsx";
import { MenuNote } from "./menu-note.tsx";
import {
  IconDownload,
  IconFileSpreadsheet,
  IconFileText,
  IconLoaderCircle,
  IconTriangleAlert,
} from "../../../icons/glyphs.ts";
import { useState } from "react";
import { useGrid } from "../../core/context.ts";
import {
  collectExport,
  MAX_EXPORT_ROWS,
  type ExportScope,
} from "../../export/collect.ts";
import { exportCsv } from "../../export/csv.ts";
import { exportExcel } from "../../export/excel.ts";
import { formatCount } from "../../core/locale.ts";

/** Download what's shown, the selection, or (server grids) every matching row. */
export function ExportMenu() {
  const grid = useGrid();
  const { serverSide, selection, data, props, text } = grid;
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const ExportIcon = busy ? IconLoaderCircle : problem ? IconTriangleAlert : IconDownload;
  const fileName = props.exportFileName ?? "export";

  const run = async (format: "csv" | "xlsx", scope: ExportScope) => {
    setBusy(true);
    setProblem(null);
    try {
      const table = await collectExport(grid, scope);
      if (format === "csv") exportCsv(table, fileName, text);
      else await exportExcel(table, fileName);
    } catch (error) {
      setProblem(error instanceof Error ? error.message : text.exportFailed);
    } finally {
      setBusy(false);
    }
  };

  const scopes: { scope: ExportScope; label: string }[] = serverSide
    ? [
        {
          scope: "shown",
          label: text.exportThisPage(formatCount(data.rows.length)),
        },
        // Every matching row needs a way to fetch them: only a data source has one.
        ...(props.dataSource
          ? [
              {
                scope: "all" as const,
                label: text.exportAllMatching(formatCount(Math.min(data.rowCount, MAX_EXPORT_ROWS))),
              },
            ]
          : []),
      ]
    : [
        {
          scope: "shown",
          label: text.exportAllFiltered(formatCount(data.rowCount)),
        },
      ];
  if (selection.ids.length > 0)
    scopes.push({
      scope: "selected",
      label: text.exportSelected(formatCount(selection.rows.length)),
    });

  return (
    <DropdownMenu>
      <Tooltip label={problem ?? (busy ? text.exportingTooltip : text.export)}>
        <DropdownMenuTrigger
          render={
            <Button
              variant="ghost"
              size="icon-sm"
              className="text-muted-foreground hover:text-foreground aria-expanded:text-foreground"
              disabled={busy}
              aria-label={busy ? text.exporting : text.export}
            />
          }
        >
          <ExportIcon
            className={
              busy ? "animate-spin" : problem ? "text-destructive" : undefined
            }
            aria-hidden="true"
          />
        </DropdownMenuTrigger>
      </Tooltip>
      <DropdownMenuContent align="end" className="w-64">
        {problem && (
          <>
            <MenuNote className="text-xs font-normal text-destructive">
              {problem}
            </MenuNote>
            <DropdownMenuSeparator />
          </>
        )}
        {(["csv", "xlsx"] as const).map((format, i) => (
          <div key={format}>
            {i > 0 && <DropdownMenuSeparator />}
            <MenuNote className="text-xs font-normal text-muted-foreground">
              {format === "csv" ? text.exportCsv : text.exportExcel}
            </MenuNote>
            {scopes.map(({ scope, label }) => (
              <DropdownMenuItem
                key={scope}
                onClick={() => void run(format, scope)}
              >
                {format === "csv" ? <IconFileText /> : <IconFileSpreadsheet />}{" "}
                {label}
              </DropdownMenuItem>
            ))}
          </div>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
