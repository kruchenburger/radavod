import { z } from "zod";
import { seenTree } from "./people";
import { certaintySchema, personIdSchema } from "./values";

const kind = z.enum(["birth", "death"]);
export const recordInput = seenTree.extend({
  person: personIdSchema,
  kind,
  date: z.string().trim().min(1).max(120),
  source: z.string().trim().max(500),
});
export type RecordInput = z.infer<typeof recordInput>;
export const records = z.array(
  z.strictObject({
    kind,
    date: z.string(),
    main: z.boolean(),
    certainty: certaintySchema,
    sources: z.array(z.string()),
  }),
);
export type Records = z.infer<typeof records>;
