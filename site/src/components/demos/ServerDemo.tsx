import { useMemo } from "react";
import { DataGrid, type GridServerSource } from "tablergrid";
import { matchesFilterModel, type GridPage, type GridRequest } from "tablergrid/contract";
import { shipmentColumns } from "./columns.tsx";
import { makeShipments, type Shipment } from "./data.ts";
import { withQuery } from "./with-query.tsx";

const ALL = makeShipments();

/** Stands in for an API: filters, searches, sorts and pages 10,000 rows, after a short delay. */
async function fakeApi(request: GridRequest, signal: AbortSignal, types: Map<string, string>) {
  await new Promise((resolve, reject) => {
    const timer = setTimeout(resolve, 350);
    signal.addEventListener("abort", () => {
      clearTimeout(timer);
      reject(signal.reason);
    });
  });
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
  const page: GridPage<Shipment> = {
    rows: rows.slice(start, start + request.pageSize),
    rowCount: rows.length,
  };
  return page;
}

function ServerDemo() {
  const columns = useMemo(() => shipmentColumns().map((c) => ({ ...c, aggregation: undefined })), []);
  const source = useMemo<GridServerSource<Shipment>>(() => {
    const types = new Map(columns.map((c) => [c.field, c.type ?? "text"]));
    return {
      queryKey: ["shipments-demo"],
      fetchRows: (request, signal) => fakeApi(request, signal, types),
    };
  }, [columns]);
  return (
    <DataGrid
      aria-label="Shipments from a server"
      dataSource={source}
      columns={columns}
      getRowId={(r) => r.id}
      height={460}
      checkboxSelection
      selectAllMatching
    />
  );
}

export default withQuery(ServerDemo);
