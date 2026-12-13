import type { z } from "zod";

/** A value of the state that is not what was written is the fault of the code. */
export function read<T>(key: string, schema: z.ZodType<T>, value: unknown): T {
  const parsed = schema.safeParse(value);
  if (!parsed.success) throw new Error(`corrupt-state ${key}`);
  return parsed.data;
}
