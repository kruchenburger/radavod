import { expect, it } from "vitest";
import { branchIndex } from "../../../web/tree/layout/branch-index";
import { familyOf } from "./family";

it("counts members on their own branches and connects named branches once in both directions", () => {
  const snapshot = familyOf({
    branches: ["A", "B", "C"],
    people: [
      { id: "a", branch: "A" },
      { id: "b", branch: "B" },
      { id: "c", parents: ["a", "b"] },
      "d",
    ],
    unions: [
      ["a", "b"],
      ["a", "b"],
      ["a", "d"],
    ],
  });
  const { rows, last } = branchIndex(snapshot, "c");
  expect(last).toBe(2);
  expect(rows.get("A")?.unions).toEqual(new Set(["B"]));
  expect(rows.get("B")?.unions).toEqual(new Set(["A"]));
  expect(rows.get("C")?.members).toEqual([]);
  expect(rows.get(null)?.members).toHaveLength(2);
  expect(
    rows
      .get(null)
      ?.generations.get(2)
      ?.map((one) => one.id),
  ).toEqual(["c"]);
  expect([...rows.values()].flatMap((row) => row.members.map((one) => one.id)).sort()).toEqual([
    "a",
    "b",
    "c",
    "d",
  ]);
});
