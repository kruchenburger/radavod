import { factOf, type LifeEvent } from "../contexts/life";
import { parseFuzzyDate } from "../kernel/fuzzy-date";
import type { Id, PersonId } from "../kernel/id";
import type { Result } from "../kernel/result";
import type { RecordInput, Records } from "../shared/records";
import { citeFact } from "./certainty";
import type { Contexts, Reading } from "./unit-of-work";

export function recordsOf(c: Reading, person: PersonId): Records {
  const citations = c.evidence.citationsOf(person);
  const records: Records = [];
  for (const event of c.life.eventsOf(person)) {
    if (event.kind !== "birth" && event.kind !== "death") continue;
    const fact = factOf(event);
    if (fact.subject !== person) continue;
    const sources = citations
      .filter((one) => one.fact.fact === fact.fact)
      .flatMap<Records[number]["sources"][number]>((one) => {
        const source = c.evidence.source(one.source);
        if (!source) return [];
        const { title, repository, accessed, note } = source;
        return accessed ? [{ title, repository, accessed, note, page: one.page }] : [title];
      });
    records.push({
      kind: event.kind,
      main: event.main,
      date: event.date?.text ?? "",
      certainty: event.certainty,
      sources,
    });
  }
  return records;
}

/** A different date starts a new version. Citations stay with the version they support. */
export function recordDate(
  c: Contexts,
  input: RecordInput,
  newId: <K extends string>(kind: K) => Id<K>,
): Result<object, { code: string }> {
  if (c.history.last() !== input.version) return { ok: false, error: { code: "stale-version" } };
  const event: LifeEvent = {
    id: newId("event"),
    kind: input.kind,
    title: "",
    date: parseFuzzyDate(input.date),
    place: null,
    participants: [{ person: input.person, role: "principal" }],
    union: null,
    main: true,
    certainty: "hypothesis",
    note: "",
  };
  const added = c.life.add(event);
  if (!added.ok) return added;
  if (!input.source) return { ok: true, value: {} };
  return citeFact(c, {
    fact: factOf(event),
    citation: newId("citation"),
    source: {
      id: newId("source"),
      title: input.source,
      ...(input.archive
        ? {
            kind: "document" as const,
            repository: input.archive.repository,
            accessed: input.archive.accessed,
            note: input.archive.note,
          }
        : { kind: "other" as const, repository: "", note: "" }),
    },
    page: input.archive?.page ?? "",
    certainty: "one-source",
  });
}
