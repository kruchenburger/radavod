import { factOf, type LifeEvent } from "../contexts/life";
import { parseFuzzyDate } from "../kernel/fuzzy-date";
import type { Id, FactRef } from "../kernel/id";
import type { Result } from "../kernel/result";
import type { Finding } from "../shared/finding";
import type { ResearchPolicy } from "../shared/research";
import { linkId } from "./add-relative";
import { citeFact } from "./certainty";
import { visibleFamily } from "./research";
import type { Contexts } from "./unit-of-work";

export function recordFinding(
  c: Contexts,
  policy: ResearchPolicy,
  input: Finding,
  newId: <K extends string>(kind: K) => Id<K>,
): Result<object, { code: string }> {
  if (c.history.last() !== input.version) return { ok: false, error: { code: "stale-version" } };
  const { visible } = visibleFamily(c, policy, input.epoch);
  const { person } = input;
  const missing = { ok: false, error: { code: "missing" } } as const;
  if (!visible.has(person)) return missing;
  let fact: FactRef;
  if (input.kind === "parent") {
    if (!input.parent || !visible.has(input.parent)) return missing;
    const id = linkId(c.kinship.get(person)?.parents ?? [], input.parent);
    const added = c.kinship.apply({
      do: "add-parent",
      child: person,
      parentage: {
        id,
        parent: input.parent,
        kind: input.relationship ?? "unknown",
        union: null,
        main: false,
        certainty: "hypothesis",
      },
    });
    if (!added.ok) return added;
    fact = { subject: person, fact: "parentage:" + id };
  } else {
    let place = null;
    if (input.kind !== "note" && input.place) {
      place = newId("place");
      const made = c.places.add({
        id: place,
        names: [{ text: input.place, language: "other", period: null }],
        affiliations: [],
        coordinates: null,
      });
      if (!made.ok) return made;
    }
    const event: LifeEvent = {
      id: newId("event"),
      kind: input.kind === "note" ? "other" : input.kind,
      title: "",
      date: input.kind !== "note" && input.date ? parseFuzzyDate(input.date) : null,
      place,
      participants: [{ person, role: "principal" }],
      union: null,
      main: input.kind !== "birth" && input.kind !== "death",
      certainty: "hypothesis",
      note: input.kind === "note" ? input.note : "",
    };
    const made = c.life.add(event);
    if (!made.ok) return made;
    if (input.kind === "note") return { ok: true, value: {} };
    fact = factOf(event);
  }
  const context = input.kind === "parent" ? [input.date, input.place] : [];
  return citeFact(c, {
    fact,
    citation: newId("citation"),
    source: {
      id: newId("source"),
      kind: "document",
      title: input.source,
      repository: input.repository,
      accessed: input.accessed,
      note: [input.assessment, ...context, input.note].filter(Boolean).join(" · "),
    },
    page: input.page,
    certainty: "hypothesis",
  });
}
