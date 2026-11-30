/**
 * Every word the grid shows or announces, so it can be translated with the `localeText` prop.
 *
 * Keys that name a number of things ("3 rows") take `(count: number, formatted: string)`: the
 * number to choose a plural form with (`Intl.PluralRules`), and the same number already
 * formatted for the grid's locale ("1,234") to show. Page numbers and ranges arrive formatted.
 */
import { GRID_OPERATOR_LABELS, type GridFilterOperator } from "../contract.ts";
import type { GridAggregation } from "../types/column.ts";

export interface GridLocaleText {
  // Values
  /** A true boolean, in cells, filters, chips and CSV files. */
  yes: string;
  /** A false boolean. */
  no: string;
  /** A group row whose value is empty. */
  emptyGroup: string;

  // Toolbar
  search: string;
  searchRows: string;
  searchPlaceholder: string;
  clearSearch: string;
  loading: string;
  refresh: string;
  refreshing: string;

  // Filter panel
  filters: string;
  filtersActive: (count: number, formatted: string) => string;
  filterLogic: string;
  filterLogicAnd: string;
  filterLogicOr: string;
  filtersEmpty: string;
  filterWhere: string;
  filterAnd: string;
  filterOr: string;
  filterColumn: string;
  filterCondition: string;
  filterValue: (column: string) => string;
  filterValueFrom: (column: string) => string;
  filterValueTo: (column: string) => string;
  filterFromPlaceholder: string;
  filterToPlaceholder: string;
  filterValuePlaceholder: string;
  filterChoose: string;
  filterChooseValues: string;
  removeFilterOn: (column: string) => string;
  addFilter: string;
  clearAllFilters: string;
  /** What the filter panel and the chips call each operator. */
  operators: Record<GridFilterOperator, string>;

  // Chips above the rows
  groupedBy: string;
  stopGroupingBy: (column: string) => string;
  expandAll: string;
  collapseAll: string;
  chipAnd: string;
  chipOr: string;
  /** A chip's value that hasn't been filled in yet. */
  chipBlank: string;
  /** A chip's "between" value. */
  chipRange: (from: string, to: string) => string;
  /** Between a chip's values ("is any of A, B"). */
  chipListSeparator: string;
  clearFilters: string;

  // Columns menu
  columns: string;
  columnsShown: (shown: string, total: string) => string;
  columnsHint: string;
  showAllColumns: string;
  resetColumns: string;

  // Density menu
  density: string;
  densityCurrent: (density: string) => string;
  densityCompact: string;
  densityStandard: string;
  densityComfortable: string;

  // Export menu
  export: string;
  exporting: string;
  exportingTooltip: string;
  exportFailed: string;
  /** The export button's name after an export failed. */
  exportFailedLabel: (problem: string) => string;
  exportCsv: string;
  exportExcel: string;
  /** A menu item's accessible name: what it exports, and in which format. */
  exportItem: (scope: string, format: string) => string;
  /** File name (without extension) when the grid has no `exportFileName`. */
  exportFileName: string;
  exportThisPage: (count: number, formatted: string) => string;
  /** Lazy mode: the rows loaded so far. */
  exportLoaded: (count: number, formatted: string) => string;
  exportAllMatching: (count: number, formatted: string) => string;
  exportAllFiltered: (count: number, formatted: string) => string;
  exportSelected: (count: number, formatted: string) => string;

  // Saved views
  savedViews: string;
  savedViewsNote: string;
  noSavedViews: string;
  deleteView: (name: string) => string;
  /** The submenu holding one "delete" item per saved view. */
  deleteViews: string;
  saveCurrentView: string;
  resetToDefault: string;
  saveViewTitle: string;
  saveViewDescription: string;
  viewName: string;
  viewNamePlaceholder: string;
  saveView: string;
  cancel: string;
  close: string;

  // Footer
  rowCount: (count: number, formatted: string) => string;
  /** The plural follows `total`. */
  rowsLoaded: (loaded: number, total: number, loadedText: string, totalText: string) => string;
  noRows: string;
  paginationRange: (from: string, to: string, total: string) => string;
  filteredFrom: (total: string) => string;
  footerSelected: (count: number, formatted: string) => string;
  loadingMore: string;
  rowsPerPage: string;
  pageOf: (page: string, pageCount: string) => string;
  pages: string;
  firstPage: string;
  previousPage: string;
  nextPage: string;
  lastPage: string;

  // Selection bar
  selectedRows: string;
  selectionCount: (count: number, formatted: string, allMatching: boolean) => string;
  selectAllMatching: (count: number, formatted: string) => string;
  clearSelection: string;

  // Totals
  aggregations: Record<GridAggregation, string>;

  // Empty, error and no-match states
  errorTitle: string;
  errorDetail: string;
  /** Banner above rows still on screen when loading new ones failed. */
  refreshFailed: string;
  /** Lazy mode: in place of a block of rows that failed to load (row numbers, formatted). */
  rowsFailed: (from: string, to: string) => string;
  tryAgain: string;
  noMatchTitle: string;
  noMatchDetail: string;
  clearFiltersAndSearch: string;
  emptyTitle: string;

  // Header
  selectAllOnPage: string;
  selectAllLoaded: string;
  details: string;
  sortHint: string;
  filtered: string;
  grouped: string;

  // Column menu
  columnMenu: (column: string) => string;
  sortAscending: string;
  sortDescending: string;
  clearSort: string;
  filter: string;
  groupBy: (column: string) => string;
  stopGrouping: string;
  pinToStart: string;
  pinToEnd: string;
  unpin: string;
  resetWidth: string;
  hideColumn: string;

  // Rows and cells
  selectRow: string;
  showDetails: string;
  hideDetails: string;
  editCell: (column: string) => string;
  saveFailed: string;
  actionsFor: (row: string) => string;
  /** How many rows a group row holds (shown as "(12)"). */
  groupRowCount: (count: number, formatted: string) => string;

  // Toolbar controls of the page's own (GridSelect)
  selectPlaceholder: string;
}

const englishPlural = new Intl.PluralRules("en");
/** "1 row", "2 rows". */
const rows = (count: number, formatted: string) =>
  `${formatted} ${englishPlural.select(count) === "one" ? "row" : "rows"}`;

export const DEFAULT_LOCALE_TEXT: GridLocaleText = {
  yes: "Yes",
  no: "No",
  emptyGroup: "(empty)",

  search: "Search",
  searchRows: "Search rows",
  searchPlaceholder: "Search…",
  clearSearch: "Clear search",
  loading: "Loading",
  refresh: "Refresh",
  refreshing: "Refreshing",

  filters: "Filters",
  filtersActive: (_count, formatted) => `Filters (${formatted} active)`,
  filterLogic: "How filters combine",
  filterLogicAnd: "Match all filters",
  filterLogicOr: "Match any filter",
  filtersEmpty: "No filters yet. Add one to narrow the rows.",
  filterWhere: "Where",
  filterAnd: "And",
  filterOr: "Or",
  filterColumn: "Column",
  filterCondition: "Condition",
  filterValue: (column) => `${column} filter value`,
  filterValueFrom: (column) => `${column} filter value, from`,
  filterValueTo: (column) => `${column} filter value, to`,
  filterFromPlaceholder: "From",
  filterToPlaceholder: "To",
  filterValuePlaceholder: "Value",
  filterChoose: "Choose",
  filterChooseValues: "Choose values",
  removeFilterOn: (column) => `Remove filter on ${column}`,
  addFilter: "Add filter",
  clearAllFilters: "Clear all",
  operators: GRID_OPERATOR_LABELS,

  groupedBy: "Grouped by",
  stopGroupingBy: (column) => `Stop grouping by ${column}`,
  expandAll: "Expand all",
  collapseAll: "Collapse all",
  chipAnd: "and",
  chipOr: "or",
  chipBlank: "…",
  chipRange: (from, to) => `${from} – ${to}`,
  chipListSeparator: ", ",
  clearFilters: "Clear filters",

  columns: "Columns",
  columnsShown: (shown, total) => `Columns (${shown} of ${total} shown)`,
  columnsHint: "Drag headers to reorder. Use a header's ⋮ menu to pin.",
  showAllColumns: "Show all",
  resetColumns: "Reset columns",

  density: "Row density",
  densityCurrent: (density) => `Row density: ${density}`,
  densityCompact: "Compact",
  densityStandard: "Standard",
  densityComfortable: "Comfortable",

  export: "Export",
  exporting: "Exporting",
  exportingTooltip: "Exporting…",
  exportFailed: "The export failed.",
  exportFailedLabel: (problem) => `Export failed: ${problem}`,
  exportCsv: "CSV",
  exportExcel: "Excel",
  exportItem: (scope, format) => `${scope}, ${format}`,
  exportFileName: "export",
  exportThisPage: (count, formatted) => `This page (${rows(count, formatted)})`,
  exportLoaded: (count, formatted) => `Loaded rows (${rows(count, formatted)})`,
  exportAllMatching: (count, formatted) => `All matching (${rows(count, formatted)})`,
  exportAllFiltered: (count, formatted) => `All filtered (${rows(count, formatted)})`,
  exportSelected: (count, formatted) => `Selected (${rows(count, formatted)})`,

  savedViews: "Saved views",
  savedViewsNote: "Saved in this browser",
  noSavedViews: "No saved views yet.",
  deleteView: (name) => `Delete view ${name}`,
  deleteViews: "Delete a view",
  saveCurrentView: "Save current view…",
  resetToDefault: "Reset to default",
  saveViewTitle: "Save view",
  saveViewDescription:
    "Keeps the filters, search, sort, columns and grouping you have now. Saving with an existing name replaces that view.",
  viewName: "Name",
  viewNamePlaceholder: "e.g. Failed this week",
  saveView: "Save view",
  cancel: "Cancel",
  close: "Close",

  rowCount: rows,
  rowsLoaded: (_loaded, total, loadedText, totalText) => `${loadedText} of ${rows(total, totalText)} loaded`,
  noRows: "No rows",
  paginationRange: (from, to, total) => `${from}–${to} of ${total}`,
  filteredFrom: (total) => `(filtered from ${total})`,
  footerSelected: (_count, formatted) => `· ${formatted} selected`,
  loadingMore: "Loading more…",
  rowsPerPage: "Rows per page",
  pageOf: (page, pageCount) => `Page ${page} of ${pageCount}`,
  pages: "Pages",
  firstPage: "First page",
  previousPage: "Previous page",
  nextPage: "Next page",
  lastPage: "Last page",

  selectedRows: "Selected rows",
  selectionCount: (_count, formatted, allMatching) =>
    allMatching ? `All ${formatted} selected` : `${formatted} selected`,
  selectAllMatching: (_count, formatted) => `Select all ${formatted}`,
  clearSelection: "Clear",

  aggregations: { sum: "Total", avg: "Average", min: "Min", max: "Max", count: "Count" },

  errorTitle: "Couldn't load the rows",
  errorDetail: "Check your connection and try again.",
  refreshFailed: "Couldn't refresh the rows.",
  rowsFailed: (from, to) => `Couldn't load rows ${from}–${to}`,
  tryAgain: "Try again",
  noMatchTitle: "No rows match",
  noMatchDetail: "Try different words, or remove some filters.",
  clearFiltersAndSearch: "Clear filters and search",
  emptyTitle: "Nothing here yet",

  selectAllOnPage: "Select all rows on this page",
  selectAllLoaded: "Select all loaded rows",
  details: "Details",
  sortHint: "Sort (Shift+click to sort by more columns)",
  filtered: "Filtered",
  grouped: "Grouped",

  columnMenu: (column) => `${column} column menu`,
  sortAscending: "Sort ascending",
  sortDescending: "Sort descending",
  clearSort: "Clear sort",
  filter: "Filter…",
  groupBy: (column) => `Group by ${column}`,
  stopGrouping: "Stop grouping",
  pinToStart: "Pin to start",
  pinToEnd: "Pin to end",
  unpin: "Unpin",
  resetWidth: "Reset width",
  hideColumn: "Hide column",

  selectRow: "Select row",
  showDetails: "Show details",
  hideDetails: "Hide details",
  editCell: (column) => `Edit ${column}`,
  saveFailed: "Couldn't save this change.",
  actionsFor: (row) => `Actions for ${row}`,
  groupRowCount: rows,

  selectPlaceholder: "Select",
};

/**
 * The defaults with an app's overrides on top. `operators` and `aggregations` merge key by key,
 * so translating one operator keeps the rest.
 */
export function mergeLocaleText(overrides: GridLocaleTextOverrides | undefined): GridLocaleText {
  if (!overrides) return DEFAULT_LOCALE_TEXT;
  return {
    ...DEFAULT_LOCALE_TEXT,
    ...overrides,
    operators: { ...DEFAULT_LOCALE_TEXT.operators, ...overrides.operators },
    aggregations: { ...DEFAULT_LOCALE_TEXT.aggregations, ...overrides.aggregations },
  };
}

/** What the `localeText` prop takes: any keys, and any single operator or aggregation label. */
export type GridLocaleTextOverrides = Partial<Omit<GridLocaleText, "operators" | "aggregations">> & {
  operators?: Partial<Record<GridFilterOperator, string>>;
  aggregations?: Partial<Record<GridAggregation, string>>;
};

/** The labels formatting needs, for code that runs outside React. */
export type BooleanText = Pick<GridLocaleText, "yes" | "no">;
