import { affiliationOn, nameOn } from "../contexts/places/index";
import { placeViewOf } from "../shared/place-view";
import type { State } from "../shared/reverse";

/** Resolve the historical names once for both the sample and a family's tree. */
export function placesAtEvents(state: State) {
  const { places, events } = placeViewOf(state);
  const byId = new Map(places.map((place) => [place.id, place]));
  return {
    places,
    events: events.map((event) => {
      const place = byId.get(event.place);
      return {
        ...event,
        name: {
          ru: place ? nameOn(place, event.date, "ru") : null,
          en: place ? nameOn(place, event.date, "en") : null,
        },
        affiliation: place ? affiliationOn(place, event.date) : null,
      };
    }),
  };
}
