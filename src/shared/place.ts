import { z } from "zod";
import { fuzzyDateSchema, languageSchema } from "./values";

const periodSchema = z.strictObject({
  from: fuzzyDateSchema.nullable(),
  to: fuzzyDateSchema.nullable(),
});

export const placeSchema = z.strictObject({
  names: z.array(
    z.strictObject({
      text: z.string(),
      language: languageSchema,
      period: periodSchema.nullable(),
    }),
  ),
  affiliations: z.array(z.strictObject({ name: z.string(), period: periodSchema.nullable() })),
  coordinates: z
    .strictObject({ lat: z.number().min(-90).max(90), lon: z.number().min(-180).max(180) })
    .nullable(),
});
