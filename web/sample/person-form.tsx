import { Button, NativeSelect, Checkbox, Group, Modal, Stack, TextInput } from "@mantine/core";
import { useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { scriptSchema, languageSchema } from "../../src/shared/values";
import { personWritten, type WritePersonInput } from "../../src/shared/people";
import type { TreeSnapshot, TreePerson } from "../../src/shared/tree";
import { call } from "../access/session";
import { textOf } from "../access/errors";
import { useLanguage } from "../app/language";
import { go } from "../app/router";
import { hrefOf, inFamily } from "./places";

type Action = WritePersonInput["action"];
const labels = {
  first: "edit.first",
  name: "edit.name",
  parent: "edit.parent",
  child: "edit.child",
  partner: "edit.partner",
} as const;
type Props = { snapshot: TreeSnapshot; person: TreePerson | null };

export function PersonForm({ snapshot, person }: Props) {
  const { t } = useLanguage();
  const [chosen, setChosen] = useState<Action | null>(null);
  const actions: Action[] = person ? ["name", "parent", "child", "partner"] : ["first"];
  return (
    <>
      <Group justify={person ? "start" : "center"} gap="xs" my="md">
        {actions.map((action) => (
          <Button
            key={action}
            variant={person ? "outline" : "filled"}
            onClick={() => setChosen(action)}
          >
            {t(labels[action])}
          </Button>
        ))}
      </Group>
      {chosen && (
        <Edit snapshot={snapshot} person={person} action={chosen} close={() => setChosen(null)} />
      )}
    </>
  );
}

function Edit({ snapshot, person, action, close }: Props & { action: Action; close: () => void }) {
  const { t } = useLanguage();
  const client = useQueryClient();
  // Keep the version seen when the form opened even if the tab refetches on focus.
  const [seen] = useState(() => ({ epoch: snapshot.epoch, version: snapshot.version }));
  const original = action === "name" ? person?.name : null;
  const [given, setGiven] = useState(original?.given ?? "");
  const [surname, setSurname] = useState(original?.surname ?? "");
  const [patronymic, setPatronymic] = useState(original?.patronymic ?? "");
  const [language, setLanguage] = useState(original?.language ?? "other");
  const [script, setScript] = useState(original?.script ?? "other");
  const [unknown, setUnknown] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const unchanged =
    original &&
    language === original.language &&
    script === original.script &&
    given.trim() === (original.given ?? "") &&
    surname.trim() === (original.surname ?? "") &&
    patronymic.trim() === (original.patronymic ?? "");
  const ready = unknown || (!unchanged && !!(given.trim() || surname.trim()));
  async function save(event: FormEvent) {
    event.preventDefault();
    if (busy || !ready) return;
    setBusy(true);
    const answer = await call("POST", "/api/people", {
      ...seen,
      action,
      ...(person ? { of: person.id } : {}),
      name: unknown ? null : { given, surname, patronymic, language, script },
    });
    if (!answer.ok) {
      setBusy(false);
      const code = answer.error.code;
      setError(
        code === "stale-version"
          ? t("edit.stale")
          : code === "third-main-blood-parent"
            ? t("edit.parents")
            : textOf(t, answer.error),
      );
      return;
    }
    const result = personWritten.safeParse(answer.value);
    if (!result.success) {
      setBusy(false);
      setError(t("health.broken"));
      return;
    }
    await client.invalidateQueries({ queryKey: ["family-tree"] });
    close();
    if (inFamily()) go(hrefOf({ screen: "person", person: result.data.person }));
  }
  return (
    <Modal
      opened
      title={t(labels[action])}
      onClose={close}
      withCloseButton={!busy}
      closeOnEscape={!busy}
      closeOnClickOutside={false}
      closeButtonProps={{ "aria-label": t("account.cancel") }}
    >
      <form onSubmit={(event) => void save(event)}>
        <Stack>
          {action === "name" ? (
            <p>{t("edit.previous")}</p>
          ) : (
            <Checkbox
              checked={unknown}
              onChange={(event) => setUnknown(event.currentTarget.checked)}
              label={t("edit.unknown")}
            />
          )}
          <TextInput
            label={t("edit.given")}
            disabled={unknown}
            maxLength={200}
            value={given}
            onChange={(event) => setGiven(event.currentTarget.value)}
          />
          <TextInput
            label={t("edit.patronymic")}
            disabled={unknown}
            maxLength={200}
            value={patronymic}
            onChange={(event) => setPatronymic(event.currentTarget.value)}
          />
          <TextInput
            label={t("edit.surname")}
            disabled={unknown}
            maxLength={200}
            value={surname}
            onChange={(event) => setSurname(event.currentTarget.value)}
          />
          <NativeSelect
            label={t("edit.language")}
            disabled={unknown}
            data={languageSchema.options.map((value) => ({ value, label: t(`name.${value}`) }))}
            value={language}
            onChange={(event) => setLanguage(languageSchema.parse(event.currentTarget.value))}
          />
          <NativeSelect
            label={t("edit.script")}
            disabled={unknown}
            data={scriptSchema.options.map((value) => ({ value, label: t(`edit.${value}`) }))}
            value={script}
            onChange={(event) => setScript(scriptSchema.parse(event.currentTarget.value))}
          />
          {error && <p role="alert">{error}</p>}
          <Button type="submit" disabled={!ready} loading={busy}>
            {t("edit.save")}
          </Button>
        </Stack>
      </form>
    </Modal>
  );
}
