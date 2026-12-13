import { z } from "zod";
import { personIdSchema, scriptSchema, languageSchema } from "./values";

export const seenTree = z.strictObject({
  epoch: z.string().min(1).max(128),
  version: z.int().nonnegative(),
});
const part = z.string().trim().max(200);
const name = z
  .strictObject({
    script: scriptSchema.default("other"),
    language: languageSchema.default("other"),
    given: part,
    surname: part,
    patronymic: part,
  })
  .refine((value) => !!(value.given || value.surname));

export const writePersonInput = z.discriminatedUnion("action", [
  seenTree.extend({ action: z.literal("first"), name: name.nullable() }),
  seenTree.extend({
    action: z.enum(["child", "parent", "partner"]),
    of: personIdSchema,
    name: name.nullable(),
  }),
  seenTree.extend({ action: z.literal("name"), of: personIdSchema, name }),
]);
export type WritePersonInput = z.infer<typeof writePersonInput>;
export const personWritten = z.strictObject({ person: personIdSchema });
