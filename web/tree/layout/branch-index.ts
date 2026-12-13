import type { TreePerson, TreeSnapshot } from "../../../src/shared/tree";
import { kinOf, listOf } from "./kin";
import { mapModelOf } from "./map-model";

export type BranchRow = {
  branch: string | null;
  members: TreePerson[];
  generations: Map<number, TreePerson[]>;
  unions: Set<string>;
};

/** Membership follows each person, even when a couple stands together on another page. */
export function branchIndex(snapshot: TreeSnapshot, line: string) {
  const kin = kinOf(snapshot);
  const model = mapModelOf(snapshot, line);
  const rows = new Map<string | null, BranchRow>();
  const add = (branch: string | null): BranchRow => {
    const row: BranchRow = { branch, members: [], generations: new Map(), unions: new Set() };
    rows.set(branch, row);
    return row;
  };
  for (const { id } of snapshot.branches) add(id);
  let last = 0;
  for (const { generation, rows: entries } of model.nodes) {
    for (const { person } of entries) {
      if (person === null) continue;
      const one = kin.person(person);
      if (!one) continue;
      const row = rows.get(one.branch) ?? add(one.branch);
      row.members.push(one);
      listOf(row.generations, generation + 1).push(one);
      last = Math.max(last, generation + 1);
    }
  }
  for (const { a, b } of kin.couples) {
    const first = kin.person(a)?.branch;
    const second = kin.person(b)?.branch;
    if (first == null || second == null || first === second) continue;
    rows.get(first)?.unions.add(second);
    rows.get(second)?.unions.add(first);
  }
  return { rows, last };
}
