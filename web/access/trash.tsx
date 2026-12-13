import { Button, Group, Stack } from "@mantine/core";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { restoreSummary, trashPage } from "../../src/shared/trash";
import { useLanguage } from "../app/language";
import { call, read } from "./session";
import { asRefusal, textOf } from "./errors";
import { Section, dateOf, Problem } from "./members";

type Input = { person: string; epoch: string; version: number };

export function MoveToTrash({ input, name }: { input: Input; name: string }) {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function move() {
    setBusy(true);
    const result = await call("POST", "/api/trash/move", input);
    if (result.ok) {
      window.location.replace("/history");
      return;
    }
    setError(result.error.code === "stale-version" ? t("history.stale") : textOf(t, result.error));
    setBusy(false);
  }
  return (
    <Stack mt="xl" align="start">
      {open ? (
        <>
          <p>{t("trash.cost", { name })}</p>
          <Group>
            <Button loading={busy} onClick={() => void move()}>
              {t("trash.confirm")}
            </Button>
            <Button variant="subtle" disabled={busy} onClick={() => setOpen(false)}>
              {t("account.cancel")}
            </Button>
          </Group>
          {error && <p role="alert">{error}</p>}
        </>
      ) : (
        <Button variant="subtle" onClick={() => setOpen(true)}>
          {t("trash.move")}
        </Button>
      )}
    </Stack>
  );
}

export function Trash({ keeper, onChange }: { keeper: boolean; onChange: () => void }) {
  const { t, locale } = useLanguage();
  const [open, setOpen] = useState(false);
  const [notice, setNotice] = useState("");
  const client = useQueryClient();
  const page = useQuery({
    enabled: open,
    queryKey: ["trash"],
    queryFn: () => read("/api/trash", trashPage),
    gcTime: 0,
    retry: false,
  });
  const data = page.data;
  return (
    <Stack mb="md" align="start">
      <Button aria-expanded={open} variant="outline" onClick={() => setOpen(!open)}>
        {t("trash.title")}
      </Button>
      {notice && <p role="status">{notice}</p>}
      {open &&
        (page.isError ? (
          <Problem refusal={asRefusal(page.error)} />
        ) : !data ? (
          <p role="status">{t("page.loading")}</p>
        ) : data.people.length === 0 ? (
          <p>{t("trash.empty")}</p>
        ) : (
          data.people.map(({ id, name, at }) => (
            <Section key={data.epoch + ":" + data.version + ":" + id}>
              <p style={{ overflowWrap: "anywhere" }}>
                {name || t("person.unnamed")} · {dateOf(locale, at)}
              </p>
              <ReturnPerson
                keeper={keeper}
                input={{ person: id, epoch: data.epoch, version: data.version }}
                done={(message) => {
                  onChange();
                  setNotice(message);
                  void client.invalidateQueries({ queryKey: ["trash"] });
                  void client.invalidateQueries({ queryKey: ["history"] });
                }}
              />
            </Section>
          ))
        ))}
    </Stack>
  );
}

function ReturnPerson({
  keeper,
  input,
  done,
}: {
  keeper: boolean;
  input: Input;
  done: (message: string) => void;
}) {
  const { t } = useLanguage();
  const [warning, warn] = useState<{ dropped: number; waiting: number; variants: number }>();
  const [erase, setErase] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function run(action: "preview" | "restore" | "erase") {
    setBusy(true);
    setError("");
    const result = await call<{ mentions: number }>("POST", "/api/trash/" + action, input);
    if (!result.ok) {
      setError(
        result.error.code === "stale-version" ? t("history.stale") : textOf(t, result.error),
      );
      setBusy(false);
      return;
    }
    if (action === "preview") {
      const plan = restoreSummary.safeParse(result.value);
      if (plan.success) warn(plan.data);
      else setError(t("error.unknown"));
      setBusy(false);
      return;
    }
    done(
      action === "restore"
        ? t("trash.restored")
        : result.value.mentions
          ? t("trash.check")
          : t("trash.erased"),
    );
  }
  return (
    <Stack>
      {error && <p role="alert">{error}</p>}
      {erase || warning ? (
        <>
          <p>{warning ? t("trash.plan", warning) : t("trash.warning")}</p>
          <Group>
            <Button loading={busy} onClick={() => void run(erase ? "erase" : "restore")}>
              {erase ? t("trash.final") : t("trash.restore")}
            </Button>
            <Button
              disabled={busy}
              variant="subtle"
              onClick={() => {
                setErase(false);
                warn(undefined);
                setError("");
              }}
            >
              {t("account.cancel")}
            </Button>
          </Group>
        </>
      ) : (
        <Group>
          <Button loading={busy} onClick={() => void run("preview")}>
            {t("trash.preview")}
          </Button>
          {keeper && (
            <Button disabled={busy} variant="subtle" onClick={() => setErase(true)}>
              {t("trash.erase")}
            </Button>
          )}
        </Group>
      )}
    </Stack>
  );
}
