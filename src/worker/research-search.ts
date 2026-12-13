import { z } from "zod";
import { mayBeAlive, searchOf } from "../shared/search";
import type { TreeSnapshot } from "../shared/tree";

export const researchQuery = z
  .strictObject({
    query: z.string().trim().min(1).max(200).optional(),
    bornFrom: z.int().min(1).max(9999).optional(),
    bornTo: z.int().min(1).max(9999).optional(),
    offset: z.int().nonnegative().default(0),
    limit: z.int().min(1).max(20).default(10),
  })
  .refine(
    ({ bornFrom, bornTo }) => bornFrom === undefined || bornTo === undefined || bornFrom <= bornTo,
  );

export function researchSearch(
  tree: TreeSnapshot,
  policy: { year: number; includeLiving: boolean },
  input: unknown,
) {
  const { query, bornFrom, bornTo, offset, limit } = researchQuery.parse(input);
  const visible = tree.people.filter((person) => {
    if (!policy.includeLiving && mayBeAlive(person, policy.year)) return false;
    if (bornFrom === undefined && bornTo === undefined) return true;
    if (!person.birth || !/^\d{1,4}$/.test(person.birth.text)) return false;
    const year = Number(person.birth.text);
    return year >= (bornFrom ?? 1) && year <= (bornTo ?? 9999);
  });
  const matches =
    query === undefined
      ? visible
      : searchOf({ ...tree, people: visible })(query).map(({ person }) => person);
  const end = offset + limit;
  return {
    people: matches
      .slice(offset, end)
      .map(({ id, name, birth, death }) => ({ id, name, birth, death })),
    next: end < matches.length ? end : null,
  };
}
