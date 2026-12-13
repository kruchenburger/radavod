import type { Point, Stop } from "./map-panel";

export const pointKey = (point: Point) => [point.lon, point.lat].join(",");
type Segment = { start: Point; end: Point; count: number };

/** Lines have no direction on the map. Count a return trip on the same stroke. */
export function overlay(stops: Stop[]) {
  const locations = new Map<string, Point & { residents?: number }>();
  const segments = new Map<string, Segment>();
  for (const { lat, lon, previous, residents } of stops) {
    const end = { lat, lon };
    const id = pointKey(end);
    locations.set(id, residents === undefined ? end : { ...end, residents });
    if (!previous || pointKey(previous) === id) continue;
    const path = [id, pointKey(previous)].sort().join("/");
    const line = segments.get(path);
    if (line) line.count++;
    else segments.set(path, { start: previous, end, count: 1 });
  }
  const dots = [...locations.values()];
  const lines = [...segments.values()];
  const focus = stops[0]?.branch === undefined ? central(dots, stops) : dots;
  return { dots, lines, focus };
}

/** Keep the full extent unless a small minority is far beyond the main group.
 * Divide each person's vote among their stops so one detailed record cannot dominate. */
function central(dots: Point[], stops: Stop[]) {
  const people = Math.round(stops.reduce((sum, p) => sum + (p.share ?? 1), 0));
  if (people < 5) return dots;
  function quantile(value: (p: Point) => number, fraction: number) {
    let remaining = people * fraction;
    for (const point of [...stops].sort((a, b) => value(a) - value(b))) {
      remaining -= point.share ?? 1;
      if (remaining <= 0) return value(point);
    }
    return Infinity;
  }
  const lat = quantile((p) => p.lat, 0.5);
  const lon = quantile((p) => p.lon, 0.5);
  const scale = Math.cos((lat * Math.PI) / 180);
  const distance = (p: Point) => Math.hypot(p.lat - lat, (p.lon - lon) * scale);
  const limit = Math.max(0.25, 3 * quantile(distance, 0.8));
  return dots.filter((p) => distance(p) <= limit);
}
