import { z } from "zod";
import { personIdSchema } from "./values";
const revision = { epoch: z.string().min(1), version: z.int().nonnegative() };
export const trashInput = z.strictObject({ ...revision, person: personIdSchema });
export type TrashInput = z.infer<typeof trashInput>;
export const trashPage = z.strictObject({
  ...revision,
  people: z.array(z.strictObject({ id: personIdSchema, name: z.string(), at: z.int() })),
});
export const restoreSummary = z.strictObject({
  dropped: z.int(),
  waiting: z.int(),
  variants: z.int(),
});
