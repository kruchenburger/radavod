import { journalOver, sqliteJournal } from "../contexts/history";
import { differ } from "../kernel/change";
import { isId, type MemberId } from "../kernel/id";
import { copySchema, type TreeCopy } from "../shared/copy";
import { takeBack, withoutErased } from "../shared/reverse";
import { putBack } from "./put-back";
import { unitOfWork, type UnitOfWork } from "./unit-of-work";
import type { Versions } from "./versions";

/** Store each changed aggregate once per edit, after the edit. Never copy a raw journal patch. */
export function treeCopy(unit: UnitOfWork, versions: Versions): TreeCopy {
  const state = new Map(Object.entries(unit.read((c) => c.history.state())));
  const authors = new Map<MemberId, number>();
  const author = (id: MemberId) => {
    if (!authors.has(id)) authors.set(id, authors.size + 1);
    return authors.get(id) ?? 0;
  };
  const entries = versions
    .entries({ limit: unit.read((c) => c.history.last()) })
    .map((entry) => {
      const changes = Array.from(new Set(entry.patches.map((p) => p.aggregate)))
        .sort()
        .map((aggregate) => {
          const value = withoutErased(aggregate, state.get(aggregate) ?? null);
          if (aggregate.startsWith("trash/") && value !== null) {
            const item = value as { by: MemberId };
            return { aggregate, value: { ...item, by: author(item.by) } };
          }
          return { aggregate, value };
        });
      for (const patch of entry.patches)
        state.set(patch.aggregate, takeBack(state.get(patch.aggregate) ?? null, patch));
      return {
        at: entry.at,
        author: author(entry.by),
        scenario: entry.scenario,
        title: entry.title,
        changes,
      };
    })
    .reverse();
  return copySchema.parse({ format: `radavod-backup`, version: 1, entries });
}

/** One outer transaction. The ordinary commands rebuild mirrors, check rows and derive the journal. */
export function restoreCopy(
  storage: DurableObjectStorage,
  copy: TreeCopy,
  makeAuthor: () => MemberId,
) {
  const unit = unitOfWork(storage, () => {});
  const journal = journalOver(sqliteJournal(storage.sql));
  if (journal.last() !== 0) return "tree-not-empty";
  const authors = new Map<number, MemberId>();
  const author = (number: number) => {
    if (!Number.isSafeInteger(number) || number < 1) throw new Error("invalid-author");
    const id = authors.get(number) ?? makeAuthor();
    authors.set(number, id);
    return id;
  };
  try {
    storage.transactionSync(() => {
      for (const entry of copy.entries) {
        const number = journal.next();
        const act = { actor: author(entry.author), now: entry.at, scenario: entry.scenario };
        const targets = entry.changes.map(({ aggregate, value }) => {
          const [kind = "", id] = aggregate.split("/");
          const owner =
            kind === "person-branch" || kind === "life" || kind === "trash"
              ? "person"
              : kind === "union-branch"
                ? "union"
                : kind;
          if (owner === "cited" ? !(isId("person", id) || isId("union", id)) : !isId(owner, id))
            throw new Error("invalid-id");
          if (kind === "trash" && value !== null) {
            const item = value as { by: number };
            return { aggregate, value: { ...item, by: author(item.by) } };
          }
          return { aggregate, value };
        });
        const result = unit.run({ ...act, expected: {} }, (c) => putBack(c, targets));
        if (!result.ok) throw new Error("invalid-version");
        // A version emptied by an erasure still has a number.
        if (journal.last() < number) journal.write(number, act, []);
        if (entry.title !== null) journal.name(number, entry.title);
        unit.read((c) => {
          for (const target of targets)
            if (differ(c.history.authored(target.aggregate), target.value))
              throw new Error("invalid-value");
        });
      }
    });
    return null;
  } catch {
    return "invalid-copy";
  }
}
