import { z } from "zod";
import { seenTree } from "./people";
import { placeSchema } from "./place";
import { eventIdSchema, languageSchema, personIdSchema, placeIdSchema } from "./values";

const date = z.string().trim().max(120);
const dated = z.strictObject({ from: date, to: date });
const name = z.string().trim().min(1).max(300);
const details = z.strictObject({
  names: z
    .array(dated.extend({ text: name, language: languageSchema }))
    .min(1)
    .max(50),
  affiliations: z.array(dated.extend({ name })).max(50),
  coordinates: placeSchema.shape.coordinates,
});
export const placeInput = z.discriminatedUnion("action", [
  seenTree.extend({ action: z.literal("edit"), id: placeIdSchema, place: details }),
  seenTree.extend({
    action: z.literal("record"),
    person: personIdSchema,
    event: z.union([
      z.strictObject({ id: eventIdSchema }),
      z.strictObject({ main: z.enum(["birth", "death"]) }),
      z.strictObject({
        kind: z.enum(["residence", "emigration", "birth", "death", "burial", "service"]),
        date,
      }),
    ]),
    place: z.union([placeIdSchema, details]).nullable(),
  }),
]);
export type PlaceInput = z.infer<typeof placeInput>;
