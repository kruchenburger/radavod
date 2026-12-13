import { expect, it } from "vitest";
import { researchSearch } from "../src/worker/research-search";
import { familyOf } from "./web/layout/family";

const tree = familyOf({
  people: [
    { id: "private", born: 1926 },
    { id: "older", born: 1925, parents: ["private"] },
    { id: "unknown" },
    { id: "last", born: 1850 },
  ],
});
const policy = { year: 2026, includeLiving: false };

it("filters before counting pages and never returns links to hidden relatives", () => {
  const page = researchSearch(tree, policy, { query: "example", limit: 1 });
  expect(page.people.map((p) => p.id)).toEqual(["older"]);
  expect(JSON.stringify(page)).not.toContain("private");
  expect(page.next).toBe(1);
  const rest = researchSearch(tree, policy, { offset: 1 });
  expect(rest.people.map((p) => p.id)).toEqual(["last"]);
  expect(rest.next).toBeNull();
  expect(researchSearch(tree, policy, { query: "private" }).people).toEqual([]);
  expect(researchSearch(tree, { ...policy, includeLiving: true }, {}).people).toHaveLength(4);
});

it("searches by place and inclusive recorded birth years", () => {
  const located = {
    ...tree,
    places: [{ id: "p", names: [{ text: "Hill", language: "en" as const }] }],
    people: tree.people.map((p) => ({ ...p, place: "p" })),
  };
  const page = researchSearch(located, policy, { query: "Hill", bornFrom: 1925, bornTo: 1925 });
  expect(page.people.map((p) => p.id)).toEqual(["older"]);
  expect(researchSearch(located, policy, { query: "Valley" }).people).toEqual([]);
});

it("bounds the page and rejects invalid ranges", () => {
  for (const input of [{ limit: 21 }, { offset: -1 }, { bornFrom: 1900, bornTo: 1800 }])
    expect(() => researchSearch(tree, policy, input)).toThrow();
});
