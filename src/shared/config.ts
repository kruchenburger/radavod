import { z } from "zod";

/** What /config tells anybody, before a sign-in. */
export const configSchema = z.object({
  /** Whether the invented family may be opened here. */
  sample: z.boolean(),
  /** Omitted for the default style, null when tiles are off. */
  mapStyle: z.string().nullable().exactOptional(),
});

export function publicStyle(value: string): string | null {
  const url = URL.canParse(value) ? new URL(value) : null;
  return url?.protocol === "https:" &&
    /^[a-z0-9.-]+$/i.test(url.hostname) &&
    !url.username &&
    !url.password &&
    !url.search &&
    !url.hash
    ? url.href
    : null;
}

export type Config = z.infer<typeof configSchema>;
