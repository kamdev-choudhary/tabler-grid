import { useMemo, useState } from "react";
import { DataGrid } from "tablergrid";
import { shipmentColumns } from "./columns.tsx";
import { makeShipments } from "./data.ts";
import { withQuery } from "./with-query.tsx";

function SelectionDemo() {
  const [rows, setRows] = useState(() => makeShipments(300));
  const columns = useMemo(() => shipmentColumns(), []);
  return (
    <DataGrid
      aria-label="Selectable shipments"
      rows={rows}
      columns={columns}
      getRowId={(r) => r.id}
      height={420}
      checkboxSelection
      isRowSelectable={(r) => r.status !== "delivered"}
      bulkActions={(selection) => (
        <button
          type="button"
          className="h-8 rounded-md px-3 text-sm font-medium hover:bg-foreground/8"
          onClick={() => {
            const ids = new Set(selection.ids);
            setRows((all) => all.map((r) => (ids.has(r.id) ? { ...r, status: "cancelled" } : r)));
            selection.clear();
          }}
        >
          Cancel {selection.ids.length} shipments
        </button>
      )}
      renderDetailPanel={(row) => (
        <p className="px-4 py-3 text-sm">
          {row.customer} ships {row.weightKg.toLocaleString("en-US")} kg from {row.origin} to{" "}
          {row.destination} with {row.carrier}.
        </p>
      )}
    />
  );
}

export default withQuery(SelectionDemo);
