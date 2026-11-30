/** 10,000 made-up freight shipments, the same on every load. */
export type Shipment = {
  id: string;
  customer: string;
  origin: string;
  destination: string;
  carrier: string;
  status: ShipmentStatus;
  shippedOn: string;
  weightKg: number;
  freight: number;
  insured: boolean;
};

export type ShipmentStatus = "booked" | "in_transit" | "delayed" | "delivered" | "cancelled";

export const STATUS_OPTIONS = [
  { value: "booked", label: "Booked" },
  { value: "in_transit", label: "In transit" },
  { value: "delayed", label: "Delayed" },
  { value: "delivered", label: "Delivered" },
  { value: "cancelled", label: "Cancelled" },
] as const;

const CUSTOMERS = [
  "Northwind Traders", "Halden Foods", "Kestrel Outdoor", "Larkspur Pharma", "Mirabel Textiles",
  "Ostrander Steel", "Pinecrest Paper", "Quillon Audio", "Ravensworth Tea", "Saltmarsh Ceramics",
  "Tidewater Marine", "Umber & Ash Furniture", "Vantage Bikes", "Wexford Glass", "Yarrow Organics",
  "Zephyr Electronics", "Bramble Toys", "Copperline Cable", "Driftwood Books", "Ember Coffee",
];
const CITIES = [
  "Rotterdam", "Hamburg", "Singapore", "Mumbai", "Dubai", "Shanghai", "Los Angeles", "Santos",
  "Antwerp", "Busan", "Felixstowe", "Valencia", "Colombo", "Durban", "Vancouver", "Yokohama",
];
const CARRIERS = ["Maersk", "MSC", "CMA CGM", "Hapag-Lloyd", "ONE", "Evergreen"];
const STATUSES: ShipmentStatus[] = [
  "delivered", "delivered", "delivered", "in_transit", "in_transit", "booked", "delayed", "cancelled",
];

function random(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function makeShipments(count = 10_000): Shipment[] {
  const rand = random(42);
  const pick = <T,>(list: readonly T[]) => list[Math.floor(rand() * list.length)]!;
  const start = Date.UTC(2026, 0, 1);
  return Array.from({ length: count }, (_, i) => {
    const origin = pick(CITIES);
    let destination = pick(CITIES);
    while (destination === origin) destination = pick(CITIES);
    const weightKg = Math.round(200 + rand() * 24_000);
    const day = new Date(start + Math.floor(rand() * 330) * 86_400_000);
    return {
      id: `SHP-${String(10_001 + i)}`,
      customer: pick(CUSTOMERS),
      origin,
      destination,
      carrier: pick(CARRIERS),
      status: pick(STATUSES),
      shippedOn: day.toISOString().slice(0, 10),
      weightKg,
      freight: Math.round(weightKg * (0.18 + rand() * 0.4) * 100) / 100,
      insured: rand() > 0.35,
    };
  });
}
