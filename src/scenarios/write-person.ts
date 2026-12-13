import type { NewPerson } from "../contexts/kinship";
import type { Id, PersonId } from "../kernel/id";
import type { NameForm } from "../kernel/name-form";
import type { Result } from "../kernel/result";
import type { WritePersonInput } from "../shared/people";
import { addRelative } from "./add-relative";
import { editPerson } from "./edit-person";
import type { Contexts } from "./unit-of-work";

export function writePerson(
  c: Contexts,
  input: WritePersonInput,
  newId: <K extends string>(kind: K) => Id<K>,
): Result<{ person: PersonId }, { code: string }> {
  if (c.history.last() !== input.version) return { ok: false, error: { code: "stale-version" } };
  const name: NameForm | null =
    input.name === null
      ? null
      : {
          ...input.name,
          id: newId("name"),
          kind: "variant",
          script: "other",
          language: "other",
          certainty: "hypothesis",
        };
  // A new spelling must not inherit evidence for the old one.
  if (input.action === "name") {
    if (!name) return { ok: false, error: { code: "bad-request" } };
    const added = c.kinship.apply({ do: "put-name", person: input.of, name });
    if (!added.ok) return added;
    const shown = editPerson(c, { id: input.of, patch: { mainName: name.id } });
    return shown.ok ? { ok: true, value: { person: input.of } } : shown;
  }
  const person: NewPerson = {
    id: newId("person"),
    sex: "unknown",
    living: "unknown",
    names: name ? [name] : [],
    mainName: name?.id ?? null,
  };
  if (input.action === "first" && c.kinship.someone())
    return { ok: false, error: { code: "tree-not-empty" } };
  const added =
    input.action === "first"
      ? c.kinship.apply({ do: "add-person", person, branch: null })
      : addRelative(
          c,
          input.action === "partner"
            ? { as: "partner", of: input.of, person, union: newId("union") }
            : { as: input.action, of: input.of, person },
        );
  return added.ok ? { ok: true, value: { person: person.id } } : added;
}
