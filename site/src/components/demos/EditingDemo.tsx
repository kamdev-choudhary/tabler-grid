import { useMemo, useState } from "react";
import { DataGrid } from "tablergrid";
import { shipmentColumns } from "./columns.tsx";
import { makeShipments } from "./data.ts";
import { withQuery } from "./with-query.tsx";

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function EditingDemo() {
  const [rows, setRows] = useState(() => makeShipments(200));
  const columns = useMemo(() => shipmentColumns({ editable: true }), []);
  return (
    <DataGrid
      aria-label="Editable shipments"
      rows={rows}
      columns={columns}
      getRowId={(r) => r.id}
      height={420}
      onCellEdit={async ({ row, field, value }) => {
        await wait(400); // a pretend API call
        if (field === "customer" && String(value).trim() === "")
          throw new Error("A shipment needs a customer.");
        setRows((all) => all.map((r) => (r.id === row.id ? { ...r, [field]: value } : r)));
      }}
    />
  );
}

export default withQuery(EditingDemo);
