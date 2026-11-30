import { useMemo } from "react";
import { DataGrid, type GridServerSource } from "tablergrid";
import { shipmentColumns } from "./columns.tsx";
import type { Shipment } from "./data.ts";
import { fakeShipmentsApi } from "./fake-api.ts";

export default function ServerDemo() {
  const columns = useMemo(() => shipmentColumns().map((c) => ({ ...c, aggregation: undefined })), []);
  const source = useMemo<GridServerSource<Shipment>>(() => {
    const types = new Map(columns.map((c) => [c.field, c.type ?? "text"]));
    return {
      fetchRows: (request, signal) => fakeShipmentsApi(request, signal, { types }),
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
