import { z } from "zod";

export const historyPage = z.strictObject({
  epoch: z.string().min(1),
  version: z.int().nonnegative(),
  entries: z.array(
    z.strictObject({
      number: z.int().positive(),
      at: z.int(),
      scenario: z.string(),
      title: z.string().nullable(),
    }),
  ),
});
export const historyInput = z
  .strictObject({
    epoch: z.string().min(1),
    version: z.int().nonnegative(),
    target: z.int().nonnegative(),
  })
  .refine((value) => value.target <= value.version);
export type HistoryInput = z.infer<typeof historyInput>;
