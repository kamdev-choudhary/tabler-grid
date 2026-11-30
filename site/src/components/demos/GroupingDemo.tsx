import { useMemo } from "react";
import { DataGrid } from "tablergrid";
import { shipmentColumns } from "./columns.tsx";
import { makeShipments } from "./data.ts";
import { withQuery } from "./with-query.tsx";

function GroupingDemo() {
  const rows = useMemo(() => makeShipments(2_000), []);
  const columns = useMemo(() => shipmentColumns(), []);
  return (
    <DataGrid
      aria-label="Shipments grouped by carrier"
      rows={rows}
      columns={columns}
      getRowId={(r) => r.id}
      height={460}
      initialState={{ grouping: ["carrier"] }}
    />
  );
}

export default withQuery(GroupingDemo);
