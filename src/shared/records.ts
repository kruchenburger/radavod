import { z } from "zod";
import { seenTree } from "./people";
import { certaintySchema, personIdSchema } from "./values";

const kind = z.enum(["birth", "death"]);
const archive = z.strictObject({
  repository: z.string().trim().min(1).max(500),
  page: z.string().trim().min(1).max(2048),
  accessed: z.iso.date(),
  note: z.string().trim().max(2000),
});
export const recordInput = seenTree
  .extend({
    person: personIdSchema,
    kind,
    date: z.string().trim().min(1).max(120),
    source: z.string().trim().max(500),
    archive: archive.exactOptional(),
  })
  .refine((value) => !value.archive || !!value.source);
export type RecordInput = z.infer<typeof recordInput>;
export const records = z.array(
  z.strictObject({
    kind,
    date: z.string(),
    main: z.boolean(),
    certainty: certaintySchema,
    sources: z.array(z.union([z.string(), archive.extend({ title: z.string() })])),
  }),
);
export type Records = z.infer<typeof records>;
