import { factOf, type LifeEvent } from "../contexts/life";
import { isId, type PersonId } from "../kernel/id";
import { mayBeAlive } from "../shared/search";
import { snapshotOf } from "../shared/snapshot";
import type { ResearchPolicy, ResearchQuery } from "../shared/research";
import { placeViewOf } from "../shared/place-view";
import type { Reading } from "./unit-of-work";

export function visibleFamily(c: Reading, policy: ResearchPolicy, epoch: string) {
  const state = c.history.state();
  const version = c.history.last();
  const tree = snapshotOf(state, { epoch, version });
  const visible = new Map(
    tree.people
      .filter((p) => policy.includeLiving || !mayBeAlive(p, policy.year))
      .map((p) => [p.id, p]),
  );
  const allows = (event: { participants: { person: string }[] }) =>
    event.participants.every((p) => visible.has(p.person));
  const hasPlace = (place: string) =>
    placeViewOf(state).events.some(
      (e) => e.place === place && e.people.every((id) => visible.has(id)),
    );
  return { visible, allows, hasPlace, version };
}

export function researchDetails(
  c: Reading,
  policy: ResearchPolicy,
  epoch: string,
  query: ResearchQuery,
) {
  const { visible, allows, hasPlace, version } = visibleFamily(c, policy, epoch);
  const { limit, offset } = query;
  const page = (items: unknown[]) => ({
    items: items.slice(offset, offset + limit),
    next: items.length > offset + limit ? offset + limit : null,
  });
  if ("place" in query) {
    const place = hasPlace(query.place) ? c.places.get(query.place) : null;
    if (!place) return null;
    return page([...place.names, ...place.affiliations]);
  }
  const eventsOf = (person: PersonId) => c.life.eventsOf(person).filter(allows);
  const sources = (person: PersonId, fact: string) =>
    c.evidence
      .citationsOf(person)
      .filter((one) => one.fact.fact === fact)
      .flatMap((one) => {
        const source = c.evidence.source(one.source);
        if (!source) return [];
        const { title, repository, accessed } = source;
        return [{ title, repository, accessed, note: source.note.slice(0, 2200), page: one.page }];
      });
  if ("person" in query) {
    const id = query.person;
    const person = visible.get(id);
    if (!person) return null;
    const { name, otherNames, birth, death } = person;
    const items: unknown[] = otherNames.map((variant) => ({ variant }));
    for (const relative of c.kinship.relatives(id)) {
      const found = visible.get(relative);
      if (!found) continue;
      const parent = person.parents.find((p) => p.parent === relative);
      const child = found.parents.find((p) => p.parent === id);
      const link = parent ?? child;
      items.push({
        relative,
        name: found.name,
        relationship: parent ? "parent" : child ? "child" : "partner",
        kind: link?.kind,
        certainty: link?.certainty,
      });
      if (link)
        items.push(
          ...sources(parent ? id : relative, "parentage:" + link.id).map((source) => ({
            relative,
            source,
          })),
        );
    }
    for (const event of eventsOf(id)) {
      const { kind, date, place, certainty, main } = event;
      items.push({
        event: event.id,
        ...(kind === "other" ? { note: event.note } : {}),
        kind,
        date: date?.text,
        place,
        certainty,
        main,
      });
      const fact = factOf(event);
      if (isId("person", fact.subject))
        items.push(
          ...sources(fact.subject, fact.fact).map((source) => ({ event: event.id, source })),
        );
    }
    return { id, name, birth, death, version, epoch, ...page(items) };
  }
  const people = [...visible.values()];
  const items = [];
  // Bound the number of per-person reads even if a page has no gaps.
  for (const person of people.slice(offset, offset + limit)) {
    if (!isId("person", person.id)) continue;
    const events = eventsOf(person.id);
    const gaps = [];
    if (person.parents.filter((p) => p.main && p.parent && visible.has(p.parent)).length < 2)
      gaps.push("missing-parents");
    if (!person.birth || !person.death || events.some((e) => !e.date)) gaps.push("missing-dates");
    if (!person.place || events.some((e) => !e.place)) gaps.push("missing-places");
    if (
      events.some((e: LifeEvent) => !c.evidence.countFor(factOf(e))) ||
      person.parents.some(
        (p) =>
          p.parent &&
          visible.has(p.parent) &&
          !c.evidence.countFor({ subject: person.id as PersonId, fact: "parentage:" + p.id }),
      )
    )
      gaps.push("unsourced");
    if (gaps.length) items.push({ id: person.id, name: person.name, gaps });
  }
  return { items, next: people.length > offset + limit ? offset + limit : null };
}
