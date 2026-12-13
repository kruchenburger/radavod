import { Button, NativeSelect, Stack, Textarea, TextInput } from "@mantine/core";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { records } from "../../src/shared/records";
import { asRefusal, textOf } from "../access/errors";
import { call, read } from "../access/session";
import { useLanguage } from "../app/language";
import { CertaintyMark } from "../tree/certainty";
import { useData } from "./data";
import classes from "./person-screen.module.css";

export function Records({ person }: { person: string }) {
  const { snapshot, mayEdit } = useData();
  const { t } = useLanguage();
  const [open, setOpen] = useState<"date" | "archive">();
  const query = useQuery({
    queryKey: ["records", person, snapshot.epoch, snapshot.version],
    queryFn: () => read("/api/records/" + person, records),
    gcTime: 0,
    retry: false,
  });
  return (
    <Stack component="section" mt="lg" gap="sm" style={{ overflowWrap: "anywhere" }}>
      <h2>{t("record.title")}</h2>
      {query.isError ? (
        <p role="alert">{textOf(t, asRefusal(query.error))}</p>
      ) : query.isPending ? (
        <p role="status">{t("page.loading")}</p>
      ) : (
        <ul className={classes.names}>
          {query.data.map((record, i) => (
            <li key={i}>
              <span className={classes.form}>
                {t(`record.${record.kind}`)} {record.date}
              </span>
              <span className={classes.kind}>{!record.main && t("record.older")}</span>
              <CertaintyMark of={record.certainty} />
              {record.sources.map((title, j) => (
                <span key={j} className={classes.form}>
                  {typeof title === "string"
                    ? title
                    : [
                        title.title,
                        title.repository,
                        title.page,
                        t("archive.accessed") + " " + title.accessed,
                        title.note,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                </span>
              ))}
            </li>
          ))}
        </ul>
      )}
      {mayEdit &&
        (open ? (
          <RecordForm
            archive={open === "archive"}
            person={person}
            close={() => setOpen(undefined)}
          />
        ) : (
          <>
            <Button variant="outline" onClick={() => setOpen("date")}>
              {t("record.add")}
            </Button>
            <Button variant="outline" onClick={() => setOpen("archive")}>
              {t("archive.add")}
            </Button>
          </>
        ))}
    </Stack>
  );
}

function RecordForm({
  person,
  close,
  archive,
}: {
  archive: boolean;
  person: string;
  close: () => void;
}) {
  const { snapshot } = useData();
  const [seen] = useState(() => ({ epoch: snapshot.epoch, version: snapshot.version }));
  const { t } = useLanguage();
  const client = useQueryClient();
  const [kind, setKind] = useState("birth");
  const [date, setDate] = useState("");
  const [source, setSource] = useState("");
  const [repository, setRepository] = useState("");
  const [page, setPage] = useState("");
  const [accessed, setAccessed] = useState("");
  const [note, setNote] = useState("");
  const incomplete = archive && (!source.trim() || !repository.trim() || !page.trim() || !accessed);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  async function save(event: FormEvent) {
    event.preventDefault();
    if (busy || incomplete || !date.trim()) return;
    setBusy(true);
    const answer = await call("POST", "/api/records", {
      ...seen,
      person,
      kind,
      date,
      source,
      ...(archive ? { archive: { repository, page, accessed, note } } : {}),
    });
    if (!answer.ok) {
      setBusy(false);
      setError(answer.error.code === "stale-version" ? t("edit.stale") : textOf(t, answer.error));
      return;
    }
    await client.invalidateQueries({ queryKey: ["family-tree"] });
    close();
  }
  return (
    <form onSubmit={(event) => void save(event)}>
      <Stack>
        <NativeSelect
          label={t("record.kind")}
          value={kind}
          onChange={(event) => setKind(event.currentTarget.value)}
          data={[
            { value: "birth", label: t("record.birth") },
            { value: "death", label: t("record.death") },
          ]}
        />
        <TextInput
          label={t("record.date")}
          value={date}
          onChange={(event) => setDate(event.currentTarget.value)}
          maxLength={120}
        />
        <TextInput
          label={archive ? t("archive.source") : t("record.source")}
          description={archive ? undefined : t("record.hint")}
          value={source}
          onChange={(event) => setSource(event.currentTarget.value)}
          maxLength={500}
        />
        {archive && (
          <>
            <TextInput
              label={t("archive.repository")}
              value={repository}
              onChange={(e) => setRepository(e.currentTarget.value)}
              maxLength={500}
            />
            <TextInput
              label={t("archive.page")}
              value={page}
              onChange={(e) => setPage(e.currentTarget.value)}
              maxLength={2048}
            />
            <TextInput
              type="date"
              label={t("archive.accessed")}
              value={accessed}
              onChange={(e) => setAccessed(e.currentTarget.value)}
            />
            <Textarea
              label={t("archive.note")}
              value={note}
              onChange={(e) => setNote(e.currentTarget.value)}
              maxLength={2000}
            />
            {(incomplete || !date.trim()) && <p>{t("archive.required")}</p>}
          </>
        )}
        <p>{t("record.note")}</p>
        {error && <p role="alert">{error}</p>}
        <Button type="submit" disabled={incomplete || !date.trim()} loading={busy}>
          {t("edit.save")}
        </Button>
        <Button variant="subtle" disabled={busy} onClick={close}>
          {t("account.cancel")}
        </Button>
      </Stack>
    </form>
  );
}
