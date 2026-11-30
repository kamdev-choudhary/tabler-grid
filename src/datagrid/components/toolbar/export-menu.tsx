import { Button } from "../../../ui/button.tsx";
import { Tooltip } from "../../../ui/tooltip.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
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
import { Fragment, useEffect, useRef, useState } from "react";
import { useGrid } from "../../core/context.ts";
import {
  collectExport,
  MAX_EXPORT_ROWS,
  type ExportScope,
} from "../../export/collect.ts";
import { exportCsv } from "../../export/csv.ts";
import { exportExcel } from "../../export/excel.ts";
import { formatCount, gridLocale } from "../../core/locale.ts";

/**
 * Download what's shown (the page, or in lazy mode the loaded rows), the selection, or (server
 * grids) every matching row.
 */
export function ExportMenu() {
  const grid = useGrid();
  const { serverSide, selection, data, props, text } = grid;
  const locale = gridLocale(grid);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const ExportIcon = busy ? IconLoaderCircle : problem ? IconTriangleAlert : IconDownload;
  const fileName = props.exportFileName ?? text.exportFileName;

  // A running export stops when another starts or the grid goes away (no more page fetches).
  const running = useRef<AbortController | null>(null);
  useEffect(() => () => running.current?.abort(), []);

  const run = async (format: "csv" | "xlsx", scope: ExportScope) => {
    running.current?.abort();
    const controller = new AbortController();
    running.current = controller;
    setBusy(true);
    setProblem(null);
    try {
      const table = await collectExport(grid, scope, controller.signal);
      if (controller.signal.aborted) return;
      if (format === "csv") exportCsv(table, fileName, text);
      else await exportExcel(table, fileName);
    } catch (error) {
      if (controller.signal.aborted) return;
      setProblem(error instanceof Error ? error.message : text.exportFailed);
    } finally {
      if (running.current === controller) {
        running.current = null;
        setBusy(false);
      }
    }
  };

  const count = (n: number) => formatCount(n, locale);
  const allMatching = Math.min(data.rowCount, MAX_EXPORT_ROWS);
  const scopes: { scope: ExportScope; label: string }[] = serverSide
    ? [
        {
          scope: "shown",
          label: (data.lazy ? text.exportLoaded : text.exportThisPage)(
            data.rows.length,
            count(data.rows.length),
          ),
        },
        // Every matching row needs a way to fetch them: only a data source has one.
        ...(props.dataSource
          ? [
              {
                scope: "all" as const,
                label: text.exportAllMatching(allMatching, count(allMatching)),
              },
            ]
          : []),
      ]
    : [
        {
          scope: "shown",
          label: text.exportAllFiltered(data.rowCount, count(data.rowCount)),
        },
      ];
  if (selection.ids.length > 0)
    scopes.push({
      scope: "selected",
      label: text.exportSelected(selection.rows.length, count(selection.rows.length)),
    });

  const buttonLabel = busy
    ? text.exporting
    : problem
      ? text.exportFailedLabel(problem)
      : text.export;

  return (
    <>
      <DropdownMenu>
        <Tooltip label={problem ?? (busy ? text.exportingTooltip : text.export)}>
          <DropdownMenuTrigger
            render={
              <Button
                variant="ghost"
                size="icon-sm"
                className="text-muted-foreground hover:text-foreground aria-expanded:text-foreground"
                disabled={busy}
                aria-label={buttonLabel}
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
          {(["csv", "xlsx"] as const).map((format, i) => {
            const formatName = format === "csv" ? text.exportCsv : text.exportExcel;
            return (
              <Fragment key={format}>
                {i > 0 && <DropdownMenuSeparator />}
                {/* A labelled group, and each item names its format: "This page, CSV". */}
                <DropdownMenuGroup>
                  <DropdownMenuLabel className="font-normal">
                    {formatName}
                  </DropdownMenuLabel>
                  {scopes.map(({ scope, label }) => (
                    <DropdownMenuItem
                      key={scope}
                      aria-label={text.exportItem(label, formatName)}
                      onClick={() => void run(format, scope)}
                    >
                      {format === "csv" ? <IconFileText /> : <IconFileSpreadsheet />}{" "}
                      {label}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuGroup>
              </Fragment>
            );
          })}
        </DropdownMenuContent>
      </DropdownMenu>
      {/* Always present, so a failure is announced when its text arrives. */}
      <span role="alert" className="sr-only">
        {problem ? text.exportFailedLabel(problem) : ""}
      </span>
    </>
  );
}
