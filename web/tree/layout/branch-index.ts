import type { TreePerson, TreeSnapshot } from "../../../src/shared/tree";
import { isOfLine, kinOf, listOf } from "./kin";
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

type Station = { branch: string | null; generation: number };
type Thread = { from: Station; to: Station };

/** One point for each occupied generation of a branch. Shared paths need only one stroke. */
export function branchThreads(
  snapshot: TreeSnapshot,
  rows: Map<string | null, BranchRow>,
  person: string,
) {
  const kin = kinOf(snapshot);
  const at = new Map<string, Station>();
  for (const { branch, generations } of rows.values()) {
    for (const [generation, members] of generations) {
      const station = { branch, generation };
      for (const member of members) at.set(member.id, station);
    }
  }
  const ties = new Map<string, Thread>();
  const origins = new Map<string, Thread>();
  const direct = new Set<string | null>();
  const join = (paths: Map<string, Thread>, a: string, b: string) => {
    const from = at.get(a),
      to = at.get(b);
    if (!from || !to || from === to) return;
    paths.set(JSON.stringify([from, to]), { from, to });
  };
  for (const id of kin.lineOf(person)) {
    const station = at.get(id);
    if (station) direct.add(station.branch);
    for (const set of kin.sets(id)) {
      if (!isOfLine(set)) continue;
      for (const parent of set.known) join(origins, parent, id);
    }
  }
  for (const { a, b } of kin.couples) {
    const first = at.get(a)?.branch,
      second = at.get(b)?.branch;
    if (first == null || second == null || !rows.get(first)?.unions.has(second)) continue;
    if (first < second) join(ties, a, b);
    else join(ties, b, a);
  }
  const ordered = [...rows.values()].sort(
    (a, b) => Number(direct.has(b.branch)) - Number(direct.has(a.branch)),
  );
  return {
    ordered,
    direct,
    chosen: at.get(person),
    ties: [...ties.values()],
    origins: [...origins.values()],
  };
}
