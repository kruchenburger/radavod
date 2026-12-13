import { expect, it } from "vitest";
import { parseFuzzyDate } from "../../src/kernel/fuzzy-date";
import { placesAtEvents } from "../../src/scenarios/places-at-events";
import { placesResponse } from "../../src/shared/place-view";

it("names one settlement in both languages as it was at each event", () => {
  const early = { from: null, to: parseFuzzyDate("1919") };
  const late = { from: parseFuzzyDate("1920"), to: null };
  const view = placesAtEvents({
    "person/a": {},
    "life/a": {
      events: ["1890", "1990"].map((id) => ({
        id,
        kind: "residence",
        main: true,
        place: "p",
        date: parseFuzzyDate(id),
        participants: [{ person: "a" }],
      })),
    },
    "place/p": {
      names: [
        { text: "Осочье", language: "ru", period: early },
        { text: "Осочьевск", language: "ru", period: late },
        { text: "Osochyevsk", language: "en", period: late },
      ],
      affiliations: [{ name: "Округ", period: early }],
      coordinates: null,
    },
  });
  const { events } = placesResponse.parse({ epoch: "e", version: 1, ...view });
  expect(events).toMatchObject([
    { name: { ru: "Осочье", en: "Осочье" }, affiliation: "Округ" },
    { name: { ru: "Осочьевск", en: "Osochyevsk" }, affiliation: null },
  ]);
});
