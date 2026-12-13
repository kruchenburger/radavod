import { Button } from "@mantine/core";
import { useId, useState } from "react";
import { copyLimit, copySchema, parseCopy, type TreeCopy } from "../../src/shared/copy";
import { textOf } from "../access/errors";
import { Section } from "../access/members";
import { call } from "../access/session";
import { useLanguage } from "../app/language";
import classes from "./import-table.module.css";

export function Copy() {
  const { t } = useLanguage();
  const id = useId();
  const [chosen, setChosen] = useState<TreeCopy>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [done, setDone] = useState(false);

  async function choose(file?: File) {
    setChosen(undefined);
    setError(undefined);
    setDone(false);
    if (!file) return;
    if (file.size > copyLimit) {
      setError(t("copy.large"));
      return;
    }
    setBusy(true);
    try {
      const text = new TextDecoder("utf-8", { fatal: true }).decode(await file.arrayBuffer());
      const copy = parseCopy(text);
      if (!copy) throw new Error("invalid-copy");
      setChosen(copy);
    } catch {
      setError(t("copy.invalid"));
    } finally {
      setBusy(false);
    }
  }
  async function transfer(copy?: TreeCopy) {
    setBusy(true);
    setError(undefined);
    setDone(false);
    try {
      const answer = await call("POST", copy ? "/api/copy/restore" : "/api/copy", copy);
      if (!answer.ok) {
        switch (answer.error.code) {
          case "too-large":
            setError(copy ? t("copy.large") : t("copy.exportLarge"));
            break;
          case "invalid-copy":
            setError(t("copy.invalid"));
            break;
          case "empty-copy":
            setError(t("copy.empty"));
            break;
          case "tree-not-empty":
            setError(t("copy.used"));
            break;
          default:
            setError(textOf(t, answer.error));
        }
        return;
      }
      if (copy) {
        setDone(true);
        setChosen(undefined);
        return;
      }
      const blob = new Blob([JSON.stringify(copySchema.parse(answer.value))], {
        type: "application/json",
      });
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = "radavod.json";
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    } catch {
      setError(t("copy.invalid"));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Section title={t("copy.title")}>
      <p className={classes.about}>{t("copy.about")}</p>
      <Button my="md" disabled={busy} onClick={() => void transfer()}>
        {t("copy.download")}
      </Button>
      <p className={classes.about}>{t("copy.cost")}</p>
      <div className={classes.file}>
        <label htmlFor={id}>{t("copy.file")}</label>
        <input
          id={id}
          type="file"
          accept=".json,application/json"
          disabled={busy}
          onChange={(event) => void choose(event.target.files?.[0])}
        />
        {chosen && (
          <Button disabled={busy} onClick={() => void transfer(chosen)}>
            {t("copy.restore")}
          </Button>
        )}
        {error && <p role="alert">{error}</p>}
        {done && <p role="status">{t("copy.done")}</p>}
      </div>
    </Section>
  );
}
