import { z } from "zod";
import { seenTree } from "./people";
import { personIdSchema } from "./values";

const target = seenTree.extend({ person: z.string().pipe(personIdSchema) });
const note = z.string().trim().max(1800);
export const noteInput = target.extend({ note: note.min(1) });
export const findingInput = target
  .extend({
    kind: z.enum([
      "parent",
      "birth",
      "death",
      "baptism",
      "burial",
      "residence",
      "occupation",
      "emigration",
      "service",
      "repression",
    ]),
    relationship: z.enum(["unknown", "blood", "adoption", "guardianship"]).optional(),
    parent: z.string().pipe(personIdSchema).optional(),
    date: z.string().trim().min(1).max(120).optional(),
    place: z.string().trim().min(1).max(200).optional(),
    source: z.string().trim().min(1).max(500),
    repository: z.string().trim().min(1).max(500),
    page: z.string().trim().min(1).max(2048),
    accessed: z.iso.date(),
    note,
    assessment: z.enum([
      "hypothesis",
      "single-source",
      "corroborated",
      "strongly-corroborated",
      "contradicted",
      "unresolved",
    ]),
  })
  .refine((value) =>
    value.kind === "parent"
      ? value.parent !== undefined
      : value.parent === undefined && value.relationship === undefined,
  );
export type Finding = z.infer<typeof findingInput> | (z.infer<typeof noteInput> & { kind: "note" });
