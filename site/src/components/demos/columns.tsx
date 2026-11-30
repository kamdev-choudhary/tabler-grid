import { defineColumns, type GridColumn } from "tablergrid";
import { STATUS_OPTIONS, type Shipment } from "./data.ts";

export const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

const STATUS_TONE: Record<Shipment["status"], string> = {
  booked: "bg-muted text-muted-foreground",
  in_transit: "bg-cobalt/12 text-cobalt",
  delayed: "bg-amber/25 text-ink",
  delivered: "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300",
  cancelled: "bg-rose-500/12 text-rose-700 dark:text-rose-300",
};

/** The shipment columns every demo shares. `editable` turns on editing for a few of them. */
export function shipmentColumns({ editable = false } = {}): GridColumn<Shipment>[] {
  return defineColumns<Shipment>([
    { field: "id", headerName: "Shipment", width: 120, pinned: "start" },
    { field: "customer", headerName: "Customer", width: 190, editable },
    {
      field: "status",
      headerName: "Status",
      type: "select",
      options: STATUS_OPTIONS,
      width: 130,
      editable,
      renderCell: ({ row, formatted }) => (
        <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_TONE[row.status]}`}>
          {formatted}
        </span>
      ),
    },
    { field: "origin", headerName: "From", width: 130 },
    { field: "destination", headerName: "To", width: 130 },
    { field: "carrier", headerName: "Carrier", width: 130 },
    { field: "shippedOn", headerName: "Shipped", type: "date", width: 130 },
    {
      field: "weightKg",
      headerName: "Weight (kg)",
      type: "number",
      width: 150,
      aggregation: "sum",
      editable,
      validate: (value) => (typeof value === "number" && value > 0 ? null : "Enter a weight above 0"),
    },
    {
      field: "freight",
      headerName: "Freight",
      type: "number",
      width: 160,
      aggregation: "sum",
      valueFormatter: (value) => money.format(Number(value)),
      aggregationFormatter: (value) => money.format(value),
    },
    { field: "insured", headerName: "Insured", type: "boolean", width: 110 },
  ]);
}
