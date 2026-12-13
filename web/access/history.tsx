import { Button, Group, Stack } from "@mantine/core";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { historyPage, type HistoryInput } from "../../src/shared/history";
import { treeSnapshotSchema } from "../../src/shared/tree";
import { useLanguage } from "../app/language";
import { wordsOf } from "../tree/words";
import { asRefusal, textOf } from "./errors";
import { Trash } from "./trash";
import { SignedIn } from "./frame";
import { Title, Section, Problem, dateOf } from "./members";
import { read, call, type Refusal } from "./session";

export function HistoryScreen() {
  const { t } = useLanguage();
  return (
    <SignedIn current="history">
      {(session) =>
        session.mayReadHistory ? (
          <Journal key={session.member} keeper={session.mayImport} />
        ) : (
          <p role="alert">{t("history.reader")}</p>
        )
      }
    </SignedIn>
  );
}
const labels = {
  "claude-note": "history.claudeNote",
  "claude-finding": "history.claudeFinding",
  "import-gedcom": "history.gedcom",
  "import-table": "history.imported",
  "person-first": "history.added",
  "person-parent": "history.added",
  "person-child": "history.added",
  "person-partner": "history.added",
  "record-birth": "history.birth",
  "place-record": "history.placeRecord",
  "place-edit": "history.placeEdit",
  "record-death": "history.death",
  "person-name": "history.name",
  "trash-move": "trash.moved",
  "trash-restore": "trash.restored",
  erase: "trash.erased",
  undo: "history.reversed",
  restore: "history.returned",
} as const;

function Journal({ keeper }: { keeper: boolean }) {
  const { t, locale } = useLanguage();
  const [before, setBefore] = useState<number>();
  const [selected, select] = useState<HistoryInput>();
  const [notice, setNotice] = useState("");
  const page = useQuery({
    queryKey: ["history", before],
    queryFn: () => read(before ? "/api/history?before=" + before : "/api/history", historyPage),
    retry: false,
    gcTime: 0,
  });
  const data = page.data;
  const last = data?.entries.at(-1)?.number;
  function show(older?: number) {
    setBefore(older);
    select(undefined);
  }
  return (
    <>
      <Title>{t("history.title")}</Title>
      <Trash
        keeper={keeper}
        onChange={() => {
          show();
          setNotice("");
        }}
      />
      {notice && <p role="status">{notice}</p>}
      {page.isPending && <p role="status">{t("page.loading")}</p>}
      {page.isError ? (
        <Problem refusal={asRefusal(page.error)} />
      ) : (
        data && (
          <Stack>
            {!data.entries.length && <p>{t("history.empty")}</p>}
            {before && (
              <Button variant="subtle" onClick={() => show()}>
                {t("history.latest")}
              </Button>
            )}
            {data.entries.map((entry) => {
              const key = Object.hasOwn(labels, entry.scenario)
                ? labels[entry.scenario as keyof typeof labels]
                : undefined;
              const open =
                entry.number === selected?.target &&
                selected.epoch === data.epoch &&
                selected.version === data.version;
              return (
                <Section key={entry.number}>
                  <Group>
                    <Button
                      variant="outline"
                      aria-expanded={open}
                      onClick={() => {
                        setNotice("");
                        select(
                          open
                            ? undefined
                            : { target: entry.number, epoch: data.epoch, version: data.version },
                        );
                      }}
                    >
                      {t("history.version", { number: entry.number })}
                    </Button>
                    <span>{dateOf(locale, entry.at)}</span>
                    <span>{entry.title ?? (key ? t(key) : "")}</span>
                  </Group>
                  {open && selected && (
                    <Preview
                      input={selected}
                      keeper={keeper}
                      done={(message) => {
                        setNotice(message);
                        show();
                        void page.refetch();
                      }}
                    />
                  )}
                </Section>
              );
            })}
            {last && last > 1 && (
              <Button variant="subtle" onClick={() => show(last)}>
                {t("history.older")}
              </Button>
            )}
          </Stack>
        )
      )}
    </>
  );
}

function Preview({
  input,
  keeper,
  done,
}: {
  input: HistoryInput;
  keeper: boolean;
  done: (message: string) => void;
}) {
  const { t, locale } = useLanguage();
  const [action, ask] = useState<"undo" | "restore">();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Refusal>();
  const query = useQuery({
    queryKey: ["preview", input],
    gcTime: 0,
    retry: false,
    queryFn: async () => {
      const answer = await call("POST", "/api/history/preview", input);
      if (!answer.ok) throw answer.error;
      return treeSnapshotSchema.parse(answer.value);
    },
  });
  function explain(refusal: Refusal) {
    switch (refusal.code) {
      case "stale-version":
        return t("history.stale");
      case "changed-since":
        return t("history.changed");
      case "irreversible":
        return t("history.erased");
      case "nothing-to-restore":
        return t("history.same");
      default:
        return textOf(t, refusal);
    }
  }
  async function confirm() {
    if (!action || busy) return;
    setBusy(true);
    const answer = await call("POST", "/api/history/" + action, input);
    setBusy(false);
    if (!answer.ok) {
      setError(answer.error);
      return;
    }
    done(action === "undo" ? t("history.undone") : t("history.restored", { number: input.target }));
  }
  if (query.isError) return <p role="alert">{explain(asRefusal(query.error))}</p>;
  if (!query.data) return <p role="status">{t("page.loading")}</p>;
  const words = wordsOf(query.data, locale);
  return (
    <>
      <details>
        <summary>{t("people.count", { count: query.data.people.length })}</summary>
        <ul>
          {query.data.people.map((one) => (
            <li key={one.id}>
              {words.name(one)} {words.years(one)}
            </li>
          ))}
        </ul>
      </details>
      {action ? (
        <>
          <p>
            {action === "undo"
              ? t("history.undoCost")
              : t("history.restoreCost", { number: input.target })}
          </p>
          <Group>
            <Button loading={busy} onClick={() => void confirm()}>
              {action === "undo" ? t("history.confirmUndo") : t("history.confirmRestore")}
            </Button>
            <Button
              variant="subtle"
              disabled={busy}
              onClick={() => {
                ask(undefined);
                setError(undefined);
              }}
            >
              {t("account.cancel")}
            </Button>
          </Group>
        </>
      ) : (
        <Group>
          <Button variant="outline" onClick={() => ask("undo")}>
            {t("history.undo")}
          </Button>
          {keeper && input.target !== input.version && (
            <Button variant="outline" onClick={() => ask("restore")}>
              {t("history.restore")}
            </Button>
          )}
        </Group>
      )}
      {error && <p role="alert">{explain(error)}</p>}
    </>
  );
}
