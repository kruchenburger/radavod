import { z } from "zod";

/** A copy travels between installations. Authors are numbered within this file only. */
export const copySchema = z.strictObject({
  format: z.literal(`radavod-backup`),
  version: z.literal(1),
  entries: z
    .array(
      z.strictObject({
        at: z.int().min(0).max(8640000000000000),
        author: z.int().positive(),
        scenario: z.string().min(1).max(100),
        title: z.string().nullable(),
        changes: z
          .array(
            z.strictObject({
              aggregate: z.string().regex(/^[a-z-]+\/[A-Za-z0-9_]+$/u),
              value: z.json(),
            }),
          )
          .refine(
            (changes) => new Set(changes.map((item) => item.aggregate)).size === changes.length,
          ),
      }),
    )
    .min(1),
});
export type TreeCopy = z.infer<typeof copySchema>;
export const copyLimit = 16000000;
