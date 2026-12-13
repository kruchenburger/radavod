import { z } from "zod";
import { personIdSchema, placeIdSchema } from "./values";

const page = {
  offset: z.int().nonnegative().default(0),
  limit: z.int().min(1).max(20).default(10),
};
export const personQuery = z.strictObject({ ...page, person: z.string().pipe(personIdSchema) });
export const gapsQuery = z.strictObject(page);
export const placeQuery = z.strictObject({ ...page, place: z.string().pipe(placeIdSchema) });
export type ResearchQuery =
  z.infer<typeof personQuery> | z.infer<typeof gapsQuery> | z.infer<typeof placeQuery>;
export type ResearchPolicy = { year: number; includeLiving: boolean };
