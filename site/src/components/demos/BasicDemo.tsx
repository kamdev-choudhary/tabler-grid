import { useMemo } from "react";
import { DataGrid } from "tablergrid";
import { shipmentColumns } from "./columns.tsx";
import { makeShipments } from "./data.ts";
import { withQuery } from "./with-query.tsx";

function BasicDemo() {
  const rows = useMemo(() => makeShipments(500), []);
  const columns = useMemo(() => shipmentColumns(), []);
  return (
    <DataGrid aria-label="Shipments" rows={rows} columns={columns} getRowId={(r) => r.id} height={420} />
  );
}

export default withQuery(BasicDemo);
