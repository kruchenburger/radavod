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

// Bound nesting before JSON decoding and recursive validation in both runtimes.
export function parseCopy(text: string) {
  let depth = 0;
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted && ch === "\\") i++;
    else if (ch === '"') quoted = !quoted;
    else if (!quoted) {
      if (ch === "[" || ch === "{") {
        if (++depth > 64) return null;
      } else if (ch === "]" || ch === "}") depth--;
    }
  }
  try {
    return copySchema.safeParse(JSON.parse(text)).data ?? null;
  } catch {
    return null;
  }
}
