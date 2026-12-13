import { expect, it } from "vitest";
import { parseFuzzyDate } from "../../src/kernel/fuzzy-date";
import { journeys } from "../../web/maps/journeys";
import { overlay } from "../../web/maps/overlay";

const people = [
  { id: "a", branch: "oak" },
  { id: "b", branch: "oak" },
  { id: "c", branch: null },
];
const at = (id: string, year: string, who = "a", place = "port") => ({
  id,
  date: year ? parseFuzzyDate(year) : null,
  people: [who],
  place,
  kind: "residence",
  main: true,
});
const home = { lat: 54, lon: 27 };
const port = { lat: 56, lon: 21 };
const places = [
  { id: "home", coordinates: home },
  { id: "port", coordinates: port },
];
const tree = { people, branches: [{ id: "oak", color: 2 }] };

it("draws separate journeys within a branch and never connects across the chosen period", () => {
  const events = [
    at("left", "1910"),
    at("other", "1905", "b"),
    at("born", "1890", "a", "home"),
    at("none", "1900", "c"),
  ];
  const result = journeys(tree, { places, events }, { branch: "oak" });
  expect(result.points).toEqual([
    { ...home, branch: 2, share: 0.5 },
    { ...port, branch: 2 },
    { ...port, branch: 2, previous: home, share: 0.5 },
  ]);
  expect(result.years).toEqual([1890, 1910]);
  expect(journeys(tree, { places, events }, { person: "a", from: 1900 }).points).toEqual([port]);
  expect(journeys(tree, { places, events }, {}).points.every((p) => p.branch === undefined)).toBe(
    true,
  );
  expect(
    journeys(tree, { places, events }, { branch: null }).rows.map((row) => row.person),
  ).toEqual(["c"]);
});

it("shows places without paths and counts each resident once across names at one point", () => {
  const view = {
    places: [...places, { id: "older", coordinates: home }],
    events: [
      at("first", "1870", "a", "older"),
      at("second", "1880", "a", "home"),
      at("third", "1881", "b", "home"),
      { ...at("visit", "1890"), kind: "wedding" },
      { ...at("alternate", "1890", "c", "home"), main: false },
      at("undated", "", "c", "home"),
      at("last", "1900", "a", "port"),
    ],
  };
  const overview = overlay(journeys(tree, view, {}).points);
  expect(overview.lines).toEqual([]);
  expect(overview.dots).toEqual([
    { ...home, residents: 2 },
    { ...port, residents: 1 },
  ]);
  expect(overlay(journeys(tree, view, { to: 1890 }).points).dots).toEqual([
    { ...home, residents: 2 },
    { ...port, residents: 0 },
  ]);
});

it.each([{ person: "a" }, { branch: "oak" }])(
  "keeps visits on the map without tracing moves to ceremonies for %o",
  (filter) => {
    const events = [
      { ...at("born", "1870", "a", "home"), kind: "birth" },
      { ...at("visit", "1880"), kind: "baptism" },
      { ...at("guest", "1890"), kind: "wedding" },
      at("returned", "1900", "a", "home"),
    ];
    const { dots, lines } = overlay(journeys(tree, { places, events }, filter).points);
    expect(dots).toEqual([home, port]);
    expect(lines).toEqual([]);
  },
);

it("gives one well documented relative the same say in the opening view as everyone else", () => {
  const far = Array.from({ length: 20 }, () => ({ lat: 45, lon: -66, share: 1 / 20 }));
  expect(overlay([...far, home, home, port, home, port]).focus).toEqual([home, port]);
});

it("combines repeated paths in either direction and ignores stationary events", () => {
  const { dots, lines } = overlay([
    home,
    { ...port, previous: home },
    { ...home, previous: port },
    { ...home, previous: home },
  ]);
  expect(dots).toEqual([home, port]);
  expect(lines).toEqual([{ start: home, end: port, count: 2 }]);
});

it("opens on the main cluster while keeping the distant stop and the whole route", () => {
  const far = { lat: 45, lon: -66, previous: home };
  const result = overlay([home, home, port, port, home, far]);
  expect(result.focus).toEqual([home, port]);
  expect(result.dots).toHaveLength(3);
  expect(result.lines).toHaveLength(1);
  const selected = overlay([home, home, port, port, home, far].map((p) => ({ ...p, branch: 0 })));
  expect(selected.focus).toEqual(selected.dots);
  expect(overlay([home, far]).focus).toHaveLength(2);
  expect(overlay([]).focus).toEqual([]);
});

it("keeps ambiguous order, variants and missing places in the list without inventing a route", () => {
  const events = [
    at("one", "1880", "a", "home"),
    at("two", "1890"),
    at("three", "1890"),
    at("later", "1900", "a", "home"),
    at("no point", "1901", "a", "unknown"),
    at("last", "1905"),
    at("no date", ""),
    { ...at("alternative", "1911"), main: false },
  ];
  const result = journeys(tree, { places, events }, { person: "a" });
  expect(result.rows).toHaveLength(events.length);
  expect(result.points).toHaveLength(5);
  expect(result.points.every((point) => !point.previous)).toBe(true);
});

it("orders before dates by the stated year without assuming a route", () => {
  const events = [
    at("unknown", ""),
    at("before", "до 1959"),
    at("early", "1814", "a", "home"),
    at("later", "1960"),
  ];
  const result = journeys(tree, { places, events }, { person: "a" });
  expect(result.rows.map((row) => row.event.id)).toEqual(["early", "before", "later", "unknown"]);
  expect(result.points.every((point) => !point.previous)).toBe(true);
});

it("includes overlapping ranges, excludes impossible years and keeps undated events separate", () => {
  const events = [
    at("before", "до 1890"),
    at("after", "после 1900"),
    at("range", "между 1880 и 1910"),
    at("undated", ""),
  ];
  const result = journeys(tree, { places, events }, { from: 1890, to: 1900 });
  expect(result.rows.map((row) => row.event.id)).toEqual(["range", "undated"]);
  expect(result.points).toHaveLength(1);
});
