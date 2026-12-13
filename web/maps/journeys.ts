import { lastDay, sortKey } from "../../src/kernel/fuzzy-date";
import type { PlaceView } from "../../src/shared/place-view";
import type { TreeBranch, TreePerson } from "../../src/shared/tree";
import type { Point, Stop } from "./map-panel";
import { pointKey } from "./overlay";

// A participant in a ceremony may only have visited the place.
const journeyKinds = new Set(["birth", "residence", "emigration", "death"]);

type Tree = {
  people: Pick<TreePerson, "id" | "branch">[];
  branches: Pick<TreeBranch, "id" | "color">[];
};
type Event = PlaceView["events"][number];
/** Order lists by the written date. A "before" date has an end but no first day. */
export function placeOrder({ date }: Pick<Event, "date">): number {
  return date ? (sortKey(date) ?? lastDay(date) ?? Infinity) : Infinity;
}

type Filters = {
  branch?: string | null;
  person?: string;
  from?: number;
  to?: number;
  residences?: boolean;
};
type Row<E> = {
  event: E;
  person: string;
  point: Point | null;
  first: number;
  last: number;
  year: number | null;
};

/** A branch contains individual paths. Nothing links one relative's stops to another's. */
export function journeys<E extends Event>(
  tree: Tree,
  view: { places: Pick<PlaceView["places"][number], "id" | "coordinates">[]; events: E[] },
  filter: Filters,
) {
  const people = new Map(tree.people.map((p) => [p.id, p.branch]));
  const branch = tree.branches.find((b) => b.id === filter.branch)?.color;
  const places = new Map(view.places.map((p) => [p.id, p.coordinates]));
  const rows: Row<E>[] = [];
  let min = Infinity,
    max = -Infinity;
  for (const event of view.events) {
    const { date } = event;
    const parsed = date?.parsed;
    const year = parsed?.from.year ?? null;
    const end = parsed?.to?.year ?? year;
    if (year !== null && end !== null) {
      min = Math.min(min, year);
      max = Math.max(max, end);
      const before = parsed?.qualifier === "before";
      const after = parsed?.qualifier === "after";
      if (
        filter.from !== undefined &&
        !after &&
        end - Number(before && !parsed?.from.month) < filter.from
      )
        continue;
      if (
        filter.to !== undefined &&
        !before &&
        year + Number(after && !parsed?.from.month) > filter.to
      )
        continue;
    }
    if (filter.residences && event.kind !== "residence") continue;
    for (const person of event.people) {
      const branch = people.get(person);
      if (branch === undefined || (filter.person !== undefined && person !== filter.person))
        continue;
      if (filter.branch !== undefined && branch !== filter.branch) continue;
      rows.push({
        event,
        person,
        point: places.get(event.place) ?? null,
        year,
        first: (date && sortKey(date)) ?? (parsed ? -Infinity : Infinity),
        last: (date && lastDay(date)) ?? Infinity,
      });
    }
  }
  rows.sort((a, b) => a.first - b.first || a.last - b.last);
  const points: Stop[] = [];
  const uncertain = new Set<Row<E>>();
  const previous = new Map<string, Row<E>>();
  const counts = new Map<string, number>();
  const overview = filter.person === undefined && filter.branch === undefined;
  const residents = new Map<string, Set<string>>();
  // Mark both ends of each overlap, including spans containing several shorter dates.
  for (const row of rows) {
    if (!row.event.main || row.year === null) continue;
    if (row.point) counts.set(row.person, (counts.get(row.person) ?? 0) + 1);
    if (overview && row.point && row.event.kind === "residence") {
      const id = pointKey(row.point);
      const here = residents.get(id) ?? new Set<string>();
      here.add(row.person);
      residents.set(id, here);
    }
    if (!journeyKinds.has(row.event.kind)) continue;
    const prior = previous.get(row.person);
    if (prior && prior.last >= row.first) {
      uncertain.add(prior);
      uncertain.add(row);
    }
    if (!prior || prior.last < row.last) previous.set(row.person, row);
  }
  previous.clear();
  for (const row of rows) {
    if (!row.event.main || row.year === null) continue;
    const trace = !overview && journeyKinds.has(row.event.kind);
    const prior = trace ? previous.get(row.person) : undefined;
    if (trace) previous.set(row.person, row);
    if (!row.point) continue;
    const point: Stop = branch === undefined ? { ...row.point } : { ...row.point, branch };
    if (overview) point.residents = residents.get(pointKey(point))?.size ?? 0;
    const count = counts.get(row.person) ?? 1;
    if (count > 1) point.share = 1 / count;
    if (prior?.point && !uncertain.has(prior) && !uncertain.has(row)) point.previous = prior.point;
    points.push(point);
  }
  const years: [number, number] | null = min <= max ? [min, max] : null;
  // Keep the open intervals above for overlap checks and route drawing.
  rows.sort((a, b) => placeOrder(a.event) - placeOrder(b.event));
  return { rows, points, years, uncertain };
}
