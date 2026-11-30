import { matchesFilterModel, type GridPage, type GridRequest } from "tablergrid/contract";
import { makeShipments, type Shipment } from "./data.ts";

const ALL = makeShipments();

export type FakeApiOptions = {
  /** Each column's type by field, so filters compare the way the grid does. */
  types: Map<string, string>;
  /** Delay before answering, in ms. Default 350. */
  latency?: number;
  /** Answer with an error instead of rows. */
  fail?: boolean;
};

/** Stands in for an API: filters, searches, sorts and pages 10,000 shipments, after a delay. */
export async function fakeShipmentsApi(
  request: GridRequest,
  signal: AbortSignal,
  { types, latency = 350, fail = false }: FakeApiOptions,
): Promise<GridPage<Shipment>> {
  await new Promise((resolve, reject) => {
    const timer = setTimeout(resolve, latency);
    signal.addEventListener("abort", () => {
      clearTimeout(timer);
      reject(signal.reason);
    });
  });
  if (fail) throw new Error("The shipments API answered 503 Service Unavailable.");
  const search = request.search.toLowerCase();
  let rows = ALL.filter(
    (row) =>
      matchesFilterModel(
        request.filters,
        (field) => row[field as keyof Shipment],
        (field) => types.get(field) as never,
      ) &&
      (!search ||
        [row.id, row.customer, row.origin, row.destination, row.carrier].some((v) =>
          v.toLowerCase().includes(search),
        )),
  );
  for (const { field, desc } of [...request.sort].reverse()) {
    rows = [...rows].sort((a, b) => {
      const x = a[field as keyof Shipment];
      const y = b[field as keyof Shipment];
      return (x < y ? -1 : x > y ? 1 : 0) * (desc ? -1 : 1);
    });
  }
  const start = request.page * request.pageSize;
  return { rows: rows.slice(start, start + request.pageSize), rowCount: rows.length };
}
