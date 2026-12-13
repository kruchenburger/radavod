import { z } from "zod";
import { seenTree } from "./people";
import { placeSchema } from "./place";
import { read } from "./read-state";
import type { State } from "./reverse";
import { fuzzyDateSchema } from "./values";

const id = z.string().min(1);
const fields = {
  id,
  kind: z.string(),
  main: z.boolean(),
  date: fuzzyDateSchema.nullable(),
};
const life = z.object({
  events: z.array(
    z.object({
      ...fields,
      place: id.nullable(),
      participants: z.array(z.object({ person: id })),
    }),
  ),
});

export const placeViewSchema = z.strictObject({
  places: z.array(placeSchema.extend({ id })),
  events: z.array(z.strictObject({ ...fields, place: id, people: z.array(id).min(1) })),
});

export type PlaceView = z.infer<typeof placeViewSchema>;
export const placesResponse = seenTree.extend({
  places: placeViewSchema.shape.places,
  events: z.array(
    placeViewSchema.shape.events.element.extend({
      name: z.strictObject({ ru: z.string().nullable(), en: z.string().nullable() }),
      affiliation: z.string().nullable(),
    }),
  ),
});

/** Read separately so opening the tree does not load the family's journeys. */
export function placeViewOf(state: State): PlaceView {
  const view: PlaceView = { places: [], events: [] };
  for (const [key, value] of Object.entries(state)) {
    if (key.startsWith("place/")) {
      view.places.push({ id: key.slice("place/".length), ...read(key, placeSchema, value) });
    } else if (key.startsWith("life/")) {
      for (const { participants, place, ...event } of read(key, life, value).events) {
        if (place === null) continue;
        const people = new Set<string>();
        for (const { person } of participants) {
          if (state[`person/${person}`] !== undefined) people.add(person);
        }
        if (people.size > 0) view.events.push({ ...event, place, people: [...people] });
      }
    }
  }
  return view;
}
