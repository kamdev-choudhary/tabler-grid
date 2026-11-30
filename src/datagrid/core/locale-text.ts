/**
 * Every word the grid shows or announces, so it can be translated with the `localeText` prop.
 * Counts arrive already formatted for the viewer's locale ("1,234"), as strings.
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
  filtersActive: (count: string) => string;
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
  exportCsv: string;
  exportExcel: string;
  exportThisPage: (count: string) => string;
  exportAllMatching: (count: string) => string;
  exportAllFiltered: (count: string) => string;
  exportSelected: (count: string) => string;

  // Saved views
  savedViews: string;
  savedViewsNote: string;
  noSavedViews: string;
  deleteView: (name: string) => string;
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
  rowCount: (count: string) => string;
  rowsLoaded: (loaded: string, total: string) => string;
  noRows: string;
  paginationRange: (from: string, to: string, total: string) => string;
  filteredFrom: (total: string) => string;
  footerSelected: (count: string) => string;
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
  selectionCount: (count: string, allMatching: boolean) => string;
  selectAllMatching: (count: string) => string;
  clearSelection: string;

  // Totals
  aggregations: Record<GridAggregation, string>;

  // Empty, error and no-match states
  errorTitle: string;
  errorDetail: string;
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
}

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
  filtersActive: (count) => `Filters (${count} active)`,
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
  exportCsv: "CSV",
  exportExcel: "Excel",
  exportThisPage: (count) => `This page (${count} rows)`,
  exportAllMatching: (count) => `All matching (${count} rows)`,
  exportAllFiltered: (count) => `All filtered (${count} rows)`,
  exportSelected: (count) => `Selected (${count} rows)`,

  savedViews: "Saved views",
  savedViewsNote: "Saved in this browser",
  noSavedViews: "No saved views yet.",
  deleteView: (name) => `Delete view ${name}`,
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

  rowCount: (count) => `${count} rows`,
  rowsLoaded: (loaded, total) => `${loaded} of ${total} rows loaded`,
  noRows: "No rows",
  paginationRange: (from, to, total) => `${from}–${to} of ${total}`,
  filteredFrom: (total) => `(filtered from ${total})`,
  footerSelected: (count) => `· ${count} selected`,
  loadingMore: "Loading more…",
  rowsPerPage: "Rows per page",
  pageOf: (page, pageCount) => `Page ${page} of ${pageCount}`,
  pages: "Pages",
  firstPage: "First page",
  previousPage: "Previous page",
  nextPage: "Next page",
  lastPage: "Last page",

  selectedRows: "Selected rows",
  selectionCount: (count, allMatching) => (allMatching ? `All ${count} selected` : `${count} selected`),
  selectAllMatching: (count) => `Select all ${count}`,
  clearSelection: "Clear",

  aggregations: { sum: "Total", avg: "Average", min: "Min", max: "Max", count: "Count" },

  errorTitle: "Couldn't load the rows",
  errorDetail: "Check your connection and try again.",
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
