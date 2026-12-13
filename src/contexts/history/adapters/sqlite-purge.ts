import type { PersonId, PlaceId, SourceId } from "../../../kernel/id";
import type { NameForm } from "../../../kernel/name-form";
import { takeBack } from "../../../shared/reverse";
import { BadWrite, CorruptRow, jsonOf } from "../../../shared/rows";
import { namesOverTime, scrubbed, wholeNames, withoutPerson, wordsOf } from "../domain/erase";
import { sqliteCheckpoints } from "./sqlite-checkpoints";
import { sqliteSnapshots } from "./sqlite-snapshot";
import { entrySchema } from "./sqlite-journal";

/** Stream matching parts so a long journal need not fit in memory. */
export function* patchesMentioning(sql: SqlStorage, text: string) {
  const rows = sql.exec<{ number: number; data: string }>(
    "SELECT number, data FROM history_entry WHERE instr(data, ?) > 0",
    text,
  );
  for (const { number, data } of rows) {
    const parsed = entrySchema.safeParse(jsonOf(data));
    if (!parsed.success) throw new CorruptRow(`entry/${number}`);
    yield* parsed.data.patches;
  }
}

/**
 * Takes a person out of the whole history: journal, names of versions, checkpoints. It looks at every
 * entry, for a name may stand in any of them. Run in the transaction that takes them out of the tree,
 * after its entry is written.
 */
export function purge(
  sql: SqlStorage,
  id: PersonId,
  forms: readonly Parts[],
  /** Names of everybody else: a whole name of somebody else is not taken. */
  others: readonly Parts[],
  /** The mark of links named by them, of this erasure. */
  link: string,
  places: ReadonlySet<PlaceId>,
  sources: ReadonlySet<SourceId>,
): void {
  // Packed, so nobody can look into it. A new one is made when the tree is opened.
  sqliteSnapshots(sql).clear();
  const own = partsWith(sql, [id]);
  // Who was erased before is in no entry, and nothing is written again.
  if (own.length === 0 && forms.length === 0 && places.size === 0 && sources.size === 0) return;
  // Packed too. New ones are made when it is time.
  sqliteCheckpoints(sql).clear();
  const entries = Map.groupBy(own, ({ number }) => number);
  const known = namesOverTime(
    [...entries.values()].map((parts) => parts.flatMap(({ entry }) => entry.patches)),
    id,
    (value, { aggregate, path, after }) => takeBack(value, { aggregate, path, before: after }),
  );
  const names = wholeNames([...forms, ...known], others);
  const words = wordsOf(names);
  const removed = new Set([...places].map((place) => `place/${place}`));
  for (const source of sources) removed.add(`source/${source}`);
  for (const { number, part, entry } of partsWith(sql, [id, ...names, ...removed])) {
    const kept = entry.patches.filter(({ aggregate }) => !removed.has(aggregate));
    const left = withoutPerson(kept, id, words, link);
    const data = JSON.stringify({ ...entry, patches: left });
    if (!entrySchema.safeParse(jsonOf(data)).success) throw new BadWrite(`entry/${number}`);
    sql.exec("UPDATE history_entry SET data = ? WHERE number = ? AND part = ?", data, number, part);
  }
  sql.exec("DELETE FROM history_subject WHERE id = ?", id);
  for (const place of [...places, ...sources])
    sql.exec("DELETE FROM history_subject WHERE id = ?", place);
  const titles = sql.exec<{ number: number; title: string }>(
    "SELECT number, title FROM history_name",
  );
  for (const { number, title } of titles.toArray()) {
    const clean = scrubbed(title, id, words);
    if (clean === title) continue;
    sql.exec("UPDATE history_name SET title = ? WHERE number = ?", String(clean), number);
  }
}

type Parts = Pick<NameForm, "given" | "patronymic" | "surname">;
const lookedAtOnce = 50;

/** The parts of entries with one of some texts in them. */
function partsWith(sql: SqlStorage, texts: readonly string[]) {
  const found = new Map<string, { number: number; part: number; data: string }>();
  // As they stand in JSON, and some at a time: each look is a look at every entry.
  const needles = texts.map((text) => JSON.stringify(text).slice(1, -1));
  for (let at = 0; at < needles.length; at += lookedAtOnce) {
    const some = needles.slice(at, at + lookedAtOnce);
    const rows = sql.exec<{ number: number; part: number; data: string }>(
      `SELECT number, part, data FROM history_entry WHERE ${some.map(() => "instr(data, ?) > 0").join(" OR ")}`,
      ...some,
    );
    for (const row of rows) found.set(`${row.number}/${row.part}`, row);
  }
  const inOrder = [...found.values()].sort((a, b) => a.number - b.number || a.part - b.part);
  return inOrder.map(({ number, part, data }) => {
    const parsed = entrySchema.safeParse(jsonOf(data));
    if (!parsed.success) throw new CorruptRow(`entry/${number}`);
    return { number, part, entry: parsed.data };
  });
}
