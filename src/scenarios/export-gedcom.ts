import { portableKind, type PlacedEvent, type Table, writeGedcom } from "../contexts/exchange";
import { parseFuzzyDate } from "../kernel/fuzzy-date";
import { isId } from "../kernel/id";
import type { Reading } from "./unit-of-work";
import type { TreeSnapshot } from "../shared/tree";

/** Only known main blood parents travel as parents. No other relationship becomes a blood link. */
export function exportGedcom(tree: TreeSnapshot, c: Reading): string | null {
  if (!tree.people.length) return null;
  const rows = new Map(tree.people.map((one, i) => [one.id, i + 1]));
  const table: Table = {
    people: [],
    unions: [],
    links: [],
    left: { notes: 0, statuses: 0 },
    problems: [],
  };
  for (const one of tree.people) {
    const parents = one.parents.flatMap((link) =>
      link.main && link.kind === "blood" && link.parent ? [rows.get(link.parent)] : [],
    );
    const forms = one.name ? [one.name, ...one.otherNames] : one.otherNames;
    const places: PlacedEvent[] = [];
    if (isId("person", one.id)) {
      for (const event of c.life.eventsOf(one.id)) {
        const { kind, date, place } = event;
        if (
          !event.main ||
          event.participants[0]?.person !== one.id ||
          !place ||
          !portableKind(kind)
        )
          continue;
        const name = c.places.nameOn(place, date, "ru");
        if (name)
          places.push({ kind, date, name, coordinates: c.places.get(place)?.coordinates ?? null });
      }
    }
    table.people.push({
      places,
      row: table.people.length + 1,
      generation: null,
      sex: one.sex === "other" ? "unknown" : one.sex,
      living: one.living,
      names: forms.map((form, i) => ({
        ...form,
        id: String(i),
        given: form.given ?? "",
        surname: form.surname ?? "",
        patronymic: form.patronymic ?? "",
      })),
      father: parents[0] ?? null,
      mother: parents[1] ?? null,
      birth: one.birth ? parseFuzzyDate(one.birth.text) : null,
      death: one.death ? parseFuzzyDate(one.death.text) : null,
      link: null,
    });
  }
  for (const union of tree.unions) {
    const a = rows.get(union.partners[0]),
      b = rows.get(union.partners[1] ?? "");
    if (a && b)
      table.unions.push({
        partners: [a, b],
        kind: union.kind === "marriage" ? "marriage" : "unknown",
      });
  }
  return writeGedcom(table);
}
