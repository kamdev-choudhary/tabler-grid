/**
 * Zod schemas for the grid's request, for servers. Import from `tablergrid/contract`:
 *
 *   const request = gridRequestSchema.parse(query);
 */
import { z } from "zod";
import {
  EMPTY_FILTER_MODEL,
  GRID_ALL_FILTER_OPERATORS,
  GRID_MAX_FILTERS,
  GRID_MAX_PAGE_SIZE,
  GRID_MAX_SORTS,
  type GridFilterItem,
  type GridFilterModel,
  type GridRequest,
  type GridSortItem,
} from "./contract.ts";

const filterValue = z.union([
  z.string().max(500),
  z.number(),
  z.boolean(),
  z.null(),
  z.array(z.union([z.string().max(500), z.number(), z.null()])).max(100),
]);

export const gridFilterItemSchema: z.ZodType<GridFilterItem> = z.object({
  /** Client-side identity of the row in the filter panel; ignored by the server. */
  id: z.string().max(64).optional(),
  field: z.string().min(1).max(64),
  operator: z.enum(GRID_ALL_FILTER_OPERATORS),
  value: filterValue.optional(),
});

export const gridFilterModelSchema = z.object({
  logic: z.enum(["and", "or"]).default("and"),
  items: z.array(gridFilterItemSchema).max(GRID_MAX_FILTERS).default([]),
});

/** A sortable field: "," and ":" would make the `field:dir,field:dir` sort parameter ambiguous. */
const sortField = z
  .string()
  .min(1)
  .max(64)
  .regex(/^[^,:]+$/, "A sort field can't contain \",\" or \":\".");

export const gridSortItemSchema: z.ZodType<GridSortItem> = z.object({
  field: sortField,
  desc: z.boolean(),
});

/**
 * Parses the grid's query string (see the file header). Use it in a controller:
 * `const grid = gridRequestSchema.parse(request.query)`.
 */
export const gridRequestSchema = z
  .object({
    page: z.coerce.number().int().min(0).max(1_000_000).default(0),
    pageSize: z.coerce
      .number()
      .int()
      .min(1)
      .max(GRID_MAX_PAGE_SIZE)
      .default(25),
    sort: z
      .string()
      .max(500)
      .optional()
      .transform((value, ctx): GridSortItem[] => {
        if (!value) return [];
        const items = value.split(",").map((part) => {
          const parts = part.split(":");
          const [field = "", dir = "asc"] = parts;
          return { field, desc: dir === "desc", dir, parts: parts.length };
        });
        if (
          items.length > GRID_MAX_SORTS ||
          items.some(
            (i) =>
              i.parts > 2 ||
              !sortField.safeParse(i.field).success ||
              (i.dir !== "asc" && i.dir !== "desc"),
          )
        ) {
          ctx.addIssue({
            code: "custom",
            message: "Sort must look like field:asc,field:desc.",
          });
          return z.NEVER;
        }
        return items.map(({ field, desc }) => ({ field, desc }));
      }),
    filters: z
      .string()
      .max(10_000)
      .optional()
      .transform((value, ctx): GridFilterModel => {
        if (!value) return EMPTY_FILTER_MODEL;
        let json: unknown;
        try {
          json = JSON.parse(value);
        } catch {
          ctx.addIssue({ code: "custom", message: "Filters must be JSON." });
          return z.NEVER;
        }
        const parsed = gridFilterModelSchema.safeParse(json);
        if (!parsed.success) {
          ctx.addIssue({ code: "custom", message: "Filters are not valid." });
          return z.NEVER;
        }
        return parsed.data;
      }),
    search: z.string().trim().max(200).default(""),
  })
  .transform((v): GridRequest => v);
