import { expect, it } from "vitest";
import { parseFuzzyDate } from "../../src/kernel/fuzzy-date";
import { placeViewOf, placeViewSchema } from "../../src/shared/place-view";

const period = { from: null, to: parseFuzzyDate("1919") };
const place = {
  names: [{ text: "Осочье", language: "ru", period }],
  affiliations: [{ name: "Округ", period }],
  coordinates: { lat: 53.8, lon: 27.1 },
};
const event = {
  id: "e",
  kind: "residence",
  date: null,
  main: true,
  participants: [{ person: "a" }, { person: "b" }, { person: "a" }],
  place: "p",
};

it("keeps historical details and every placed event once, without private notes", () => {
  const variant = { ...event, id: "v", kind: "birth", main: false, date: parseFuzzyDate("1890") };
  const view = placeViewOf({
    "person/a": {},
    "person/b": {},
    "place/p": place,
    "place/q": { ...place, coordinates: null },
    "life/a": {
      events: [{ ...event, note: "private" }, variant, { ...event, id: "x", place: null }],
    },
    "trash/c": { events: [event] },
  });
  const { participants: _, ...fields } = event;
  expect(placeViewSchema.parse(view)).toEqual({
    places: [
      { id: "p", ...place },
      { id: "q", ...place, coordinates: null },
    ],
    events: [
      { ...fields, people: ["a", "b"] },
      { ...fields, id: "v", kind: "birth", main: false, date: variant.date, people: ["a", "b"] },
    ],
  });
});

it("omits erased participants and events without remaining people", () => {
  const view = placeViewOf({
    "person/b": {},
    "place/p": place,
    "life/b": { events: [event, { ...event, participants: [{ person: "erased" }] }] },
  });
  expect(view.events.map((one) => one.people)).toEqual([["b"]]);
});

it("rejects points outside the globe", () => {
  expect(() => placeViewOf({ "place/p": { ...place, coordinates: { lat: 91, lon: 0 } } })).toThrow(
    "corrupt-state place/p",
  );
});
