import type { PlacePatch } from "../contexts/places";
import { parseFuzzyDate } from "../kernel/fuzzy-date";
import type { Id, PlaceId } from "../kernel/id";
import type { Result } from "../kernel/result";
import type { PlaceInput } from "../shared/place-input";
import type { Contexts } from "./unit-of-work";

const dateOf = (text: string) => (text ? parseFuzzyDate(text) : null);
function periodOf(from: string, to: string) {
  return from || to ? { from: dateOf(from), to: dateOf(to) } : null;
}

function detailsOf(input: Extract<PlaceInput, { action: "edit" }>["place"]) {
  return {
    names: input.names.map(({ from, to, ...name }) => ({ ...name, period: periodOf(from, to) })),
    affiliations: input.affiliations.map(({ name, from, to }) => ({
      name,
      period: periodOf(from, to),
    })),
    coordinates: input.coordinates,
  } satisfies PlacePatch;
}

/** A change to a shared place is explicit. Choosing a different place changes only the event. */
export function writePlace(
  c: Contexts,
  input: PlaceInput,
  newId: <K extends string>(kind: K) => Id<K>,
): Result<object, { code: string }> {
  if (c.history.last() !== input.version) return { ok: false, error: { code: "stale-version" } };
  if (input.action === "edit") return c.places.edit(input.id, detailsOf(input.place));
  const { event, person } = input;
  let place: PlaceId | null;
  if (input.place === null || typeof input.place === "string") place = input.place;
  else {
    place = newId("place");
    const added = c.places.add({ id: place, ...detailsOf(input.place) });
    if (!added.ok) return added;
  }
  if ("kind" in event) {
    if (!place) return { ok: false, error: { code: "bad-request" } };
    return c.life.add({
      id: newId("event"),
      kind: event.kind,
      date: dateOf(event.date),
      place,
      participants: [{ person, role: "principal" }],
      main: true,
      title: "",
      note: "",
      union: null,
      certainty: "hypothesis",
    });
  }
  const current = "id" in event ? c.life.event(person, event.id) : c.life.main(person, event.main);
  if (!current) return { ok: false, error: { code: "missing" } };
  return c.life.edit(person, { ...current, place });
}
