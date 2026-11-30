/**
 * Deterministic benchmark data: the same rows on every run and every machine, so results are
 * comparable. Five column types (text, number, date "YYYY-MM-DD", select, boolean) with about
 * 10% empty cells in every nullable column.
 */
import type { GridColumn } from "../src/datagrid/types/column.ts";
import type { GridFilterModel } from "../src/datagrid/contract.ts";

export type BenchRow = {
  id: string;
  name: string | null;
  city: string | null;
  status: string | null;
  amount: number | null;
  createdAt: string | null;
  active: boolean | null;
};

/** mulberry32: tiny, fast, good enough for test data. */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const FIRST = ["Ana", "Bo", "Cyril", "Dana", "Emil", "Fatima", "Goran", "Hana", "Ivo", "Jana", "Karim", "Lena", "Mateo", "Nora", "Omar", "Petra", "Quinn", "Rosa", "Sami", "Tereza", "Uma", "Viktor", "Wen", "Yusuf", "Zoe"];
const LAST = ["Andersen", "Berger", "Costa", "Dvořák", "Eriksen", "Fischer", "García", "Horvat", "Ivanova", "Jansen", "Kowalski", "Larsen", "Müller", "Novak", "Olsen", "Petrov", "Rossi", "Schmidt", "Tanaka", "Weber"];
const CITIES = ["Rotterdam", "Hamburg", "Antwerp", "Gdańsk", "Valencia", "Le Havre", "Bremerhaven", "Genoa", "Piraeus", "Algeciras", "Felixstowe", "Göteborg", "Marseille", "Trieste", "Constanța", "Bilbao"];

export const STATUS_OPTIONS = [
  { value: "open", label: "Open" },
  { value: "in_transit", label: "In transit" },
  { value: "customs", label: "At customs" },
  { value: "delivered", label: "Delivered" },
  { value: "cancelled", label: "Cancelled" },
  { value: "on_hold", label: "On hold" },
] as const;

const NULL_RATE = 0.1;
const DAY_MS = 86_400_000;
const START = Date.UTC(2022, 0, 1);

export function makeRows(count: number, seed = 42): BenchRow[] {
  const rnd = seededRandom(seed);
  const pick = <T>(list: readonly T[]) => list[Math.floor(rnd() * list.length)]!;
  const maybe = <T>(value: T): T | null => (rnd() < NULL_RATE ? null : value);
  const rows: BenchRow[] = new Array(count);
  for (let i = 0; i < count; i++) {
    const day = new Date(START + Math.floor(rnd() * 4 * 365) * DAY_MS).toISOString().slice(0, 10);
    rows[i] = {
      id: `SHP-${String(i).padStart(6, "0")}`,
      name: maybe(`${pick(FIRST)} ${pick(LAST)}`),
      city: maybe(pick(CITIES)),
      status: maybe(pick(STATUS_OPTIONS).value),
      amount: maybe(Math.round(rnd() * 100_000) / 100),
      createdAt: maybe(day),
      active: maybe(rnd() < 0.5),
    };
  }
  return rows;
}

export const COLUMNS: GridColumn<BenchRow>[] = [
  { field: "id", headerName: "ID" },
  { field: "name", headerName: "Name" },
  { field: "city", headerName: "City" },
  { field: "status", headerName: "Status", type: "select", options: STATUS_OPTIONS },
  { field: "amount", headerName: "Amount", type: "number", aggregation: "sum" },
  { field: "createdAt", headerName: "Created", type: "date" },
  { field: "active", headerName: "Active", type: "boolean" },
];

export const ROWS_10K = makeRows(10_000);
export const ROWS_100K = makeRows(100_000);

/** Filter models used across the filtering and request benchmarks. */
export const FILTERS = {
  single: { logic: "and", items: [{ field: "amount", operator: "gt", value: 500 }] },
  and3: {
    logic: "and",
    items: [
      { field: "status", operator: "isAnyOf", value: ["open", "in_transit", "customs"] },
      { field: "amount", operator: "between", value: [100, 800] },
      { field: "createdAt", operator: "onOrAfter", value: "2023-01-01" },
    ],
  },
  or3: {
    logic: "or",
    items: [
      { field: "name", operator: "contains", value: "ber" },
      { field: "active", operator: "is", value: true },
      { field: "createdAt", operator: "before", value: "2022-03-01" },
    ],
  },
  five: {
    logic: "and",
    items: [
      { field: "name", operator: "contains", value: "an" },
      { field: "city", operator: "startsWith", value: "g" },
      { field: "status", operator: "isNoneOf", value: ["cancelled"] },
      { field: "amount", operator: "gte", value: 50 },
      { field: "createdAt", operator: "between", value: ["2022-06-01", "2025-06-30"] },
    ],
  },
  none: { logic: "and", items: [] },
} satisfies Record<string, GridFilterModel>;

export const SEARCH = "berg";
