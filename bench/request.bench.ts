/**
 * The server request: what the grid encodes into a query string, and what the API parses back
 * with zod. `encodeGridRequest` comes from the contract entry point (src/contract.ts), which the
 * main entry (src/index.ts) re-exports; the main entry also pulls in the React components, which
 * the node benchmark project can't load.
 */
import { describe, test } from "vitest";
import { encodeGridRequest as encodeGridRequestImport, type GridRequest } from "../src/contract.ts";
import { gridRequestSchema as gridRequestSchemaImport } from "../src/zod.ts";
import { FILTERS } from "./data.ts";
import { LIGHT, times } from "./options.ts";

const encodeGridRequest = encodeGridRequestImport;
const gridRequestSchema = gridRequestSchemaImport;

const REQUEST: GridRequest = {
  page: 3,
  pageSize: 50,
  sort: [
    { field: "status", desc: false },
    { field: "amount", desc: true },
  ],
  filters: FILTERS.five,
  search: "berg",
};

describe("grid request", () => {
  // What a server framework hands the API: the query string as a record of strings.
  const encoded = encodeGridRequest(REQUEST);

  test("round trip", async ({ bench }) => {
    await bench.compare(
      bench("encodeGridRequest x1000", times(1000, () => encodeGridRequest(REQUEST))),
      bench("gridRequestSchema.parse x1000", times(1000, () => gridRequestSchema.parse(encoded))),
      bench(
        "encode → query string → parse x1000",
        times(1000, () => {
          const params = new URLSearchParams(encodeGridRequest(REQUEST)).toString();
          return gridRequestSchema.parse(Object.fromEntries(new URLSearchParams(params)));
        }),
      ),
      LIGHT,
    );
  });
});
