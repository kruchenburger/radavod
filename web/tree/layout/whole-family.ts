import { placeFamily } from "./generations";
import type { Kin } from "./kin";

/**
 * relatives-tree stops at spouses and distant cousins. Start another tree from
 * each remaining relative, matching its generation to the first shared tie.
 * An unrelated family has its own columns, starting at the top.
 */
export function wholeFamily(kin: Kin, focus: string) {
  const remaining = new Set(kin.ids);
  const grid = new Map<string, { left: number; top: number }>();
  const queue = [{ id: focus, top: 0, left: 0 }];
  let west = 0,
    east = 0,
    min = 0,
    max = 0;
  const occupied = new Map<number, Set<number>>();
  for (let i = 0; remaining.size;) {
    const next = queue[i++] ?? { id: remaining.values().next().value!, top: min, left: east + 2 };
    if (!remaining.has(next.id)) continue;
    const part = placeFamily(kin, next.id, remaining);
    const root = part.grid.get(next.id)!;
    const shift = next.top - root.top;
    // A column is half a card. Keep a free column on either side of every centre.
    const points = [...part.grid.values()];
    const fits = (x: number) => points.every((p) => !occupied.get(p.top + shift)?.has(p.left + x));
    let offset = next.left - root.left;
    for (let d = 1; !fits(offset); d++)
      offset = next.left - root.left + (d % 2 === 0 ? 1 : -1) * Math.ceil(d / 2);

    for (const [id, point] of part.grid) {
      const top = point.top + shift;
      const left = point.left + offset;
      grid.set(id, { top, left });
      const row = occupied.get(top) ?? new Set<number>();
      occupied.set(
        top,
        row
          .add(left - 1)
          .add(left)
          .add(left + 1),
      );
      west = Math.min(west, left);
      east = Math.max(east, left);
      min = Math.min(min, top);
      max = Math.max(max, top);
      remaining.delete(id);
      for (const parent of kin.sets(id)[0]?.known ?? [])
        queue.push({ id: parent, left, top: top - 2 });
      for (const { child } of kin.children(id)) queue.push({ id: child, left, top: top + 2 });
      for (const { other } of kin.unions(id)) if (other) queue.push({ id: other, left, top });
    }
  }
  for (const point of grid.values()) {
    point.top -= min;
    point.left -= west;
  }
  return { grid, canvas: { width: east - west + 2, height: max - min + 2 } };
}
