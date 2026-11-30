import { useMemo, useState } from "react";
import { actionsColumn, DataGrid } from "tablergrid";
import { IconTrash2 } from "tablergrid/icons";
import { shipmentColumns, money } from "./columns.tsx";
import { makeShipments, type Shipment } from "./data.ts";
import { withQuery } from "./with-query.tsx";

/** The landing page's grid: every feature on, 10,000 rows. */
function ShipmentsDemo() {
  const [rows, setRows] = useState(() => makeShipments());
  const columns = useMemo(
    () => [
      actionsColumn<Shipment>({
        label: (row) => row.id,
        items: (row) => [
          {
            label: "Delete shipment",
            icon: IconTrash2,
            destructive: true,
            onSelect: () => setRows((all) => all.filter((r) => r.id !== row.id)),
          },
        ],
      }),
      ...shipmentColumns({ editable: true }),
    ],
    [],
  );

  return (
    <DataGrid
      aria-label="Shipments"
      rows={rows}
      columns={columns}
      getRowId={(row) => row.id}
      checkboxSelection
      stateKey="demo"
      height={600}
      exportFileName="shipments"
      searchPlaceholder="Search customers, cities, carriers…"
      onCellEdit={({ row, field, value }) =>
        setRows((all) => all.map((r) => (r.id === row.id ? { ...r, [field]: value } : r)))
      }
      bulkActions={(selection) => (
        <button
          type="button"
          className="h-8 rounded-md px-3 text-sm font-medium text-destructive hover:bg-destructive/10"
          onClick={() => {
            const ids = new Set(selection.ids);
            setRows((all) => all.filter((r) => !ids.has(r.id)));
            selection.clear();
          }}
        >
          Delete selected
        </button>
      )}
      renderDetailPanel={(row) => (
        <dl className="grid grid-cols-2 gap-x-8 gap-y-1 px-4 py-3 text-sm sm:grid-cols-4">
          <div>
            <dt className="text-muted-foreground">Route</dt>
            <dd className="font-medium">
              {row.origin} to {row.destination}
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Carrier</dt>
            <dd className="font-medium">{row.carrier}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Rate</dt>
            <dd className="font-medium">{money.format(row.freight / row.weightKg)} per kg</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Cover</dt>
            <dd className="font-medium">{row.insured ? "Insured" : "Not insured"}</dd>
          </div>
        </dl>
      )}
    />
  );
}

export default withQuery(ShipmentsDemo);
