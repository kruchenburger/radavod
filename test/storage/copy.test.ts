import { it, expect } from "vitest";
import { treeCopy, restoreCopy } from "../../src/scenarios/copy";
import { eraseHere } from "../../src/scenarios/erase";
import { versionsOf } from "../../src/scenarios/versions";
import { addPerson, addParent, anna, event, inTree, person } from "./tree";

it("keeps a removed parent out of every version of a transferred tree", async () => {
  const copy = await inTree(({ work, storage }) => {
    const run = (now: number, add: (c: Parameters<typeof addPerson>[0]) => void) =>
      work.run({ actor: anna, now, scenario: "add", expected: {} }, (c) => {
        add(c);
        return { ok: true, value: {} };
      });
    expect(run(1, (c) => addPerson(c, "Elm")).ok).toBe(true);
    expect(
      run(2, (c) => {
        addPerson(c, "Leaf");
        addParent(c, "Leaf", "Elm", { id: "p1" });
      }).ok,
    ).toBe(true);
    expect(eraseHere(work, { actor: anna, now: 3 }, person("Elm"), () => event("e")).ok).toBe(true);
    return treeCopy(work, versionsOf(storage, work));
  });
  expect(JSON.stringify(copy)).not.toContain(person("Elm"));
  expect(JSON.stringify(copy)).not.toContain("Elm");
  await inTree(async ({ storage, work }) => {
    expect(restoreCopy(storage, copy, () => anna)).toBeNull();
    const versions = versionsOf(storage, work);
    for (let n = 1; n <= copy.entries.length; n++) {
      const state = await versions.at(n);
      expect(state).not.toBeNull();
      expect(JSON.stringify(state)).not.toContain(person("Elm"));
      expect(JSON.stringify(state)).not.toContain("Elm");
    }
    expect(treeCopy(work, versions)).toEqual(copy);
  });
});
