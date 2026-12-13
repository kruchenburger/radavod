import { mayBeAlive } from "../../src/shared/search";
import { Button, NativeSelect, Stack, TextInput } from "@mantine/core";
import { useState } from "react";
import type { TreePerson } from "../../src/shared/tree";
import { useLanguage } from "../app/language";
import { archiveLinks, spellings } from "./archives";
import { useData } from "./data";
import classes from "./person-screen.module.css";

type Props = { person: TreePerson };
export function ArchivePanel({ person }: Props) {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  return (
    <Stack mt="lg" gap="sm" style={{ overflowWrap: "anywhere" }}>
      <Button variant="outline" aria-expanded={open} onClick={() => setOpen(!open)}>
        {t("archive.title")}
      </Button>
      {open && <Search person={person} />}
    </Stack>
  );
}

function Search({ person }: Props) {
  const { t } = useLanguage();
  const { words } = useData();
  const variants = [
    ...new Set(
      [person.name, ...person.otherNames]
        .flatMap((form) => {
          if (!form) return [];
          const { given, patronymic, surname } = form;
          return [
            [given, patronymic, surname],
            [given, surname],
          ].flatMap((parts) => spellings(parts.filter(Boolean).join(" ").trim()));
        })
        .filter(Boolean),
    ),
  ];
  const [allowed, setAllowed] = useState(false);
  const [name, setName] = useState(variants[0] ?? "");
  const [years, setYears] = useState(() =>
    [person.birth, person.death]
      .flatMap((date) => (date?.qualifier === "exact" ? [date.text] : []))
      .join(" "),
  );
  const [place, setPlace] = useState(words.place(person.place) ?? "");
  const query = [name.trim(), years.trim(), place.trim()].filter(Boolean).join(" ");
  return (
    <>
      <p>{t("archive.notice")}</p>
      {!allowed && mayBeAlive(person, new Date().getFullYear()) ? (
        <>
          <p style={{ color: "var(--warning)" }}>{t("archive.living")}</p>
          <Button variant="outline" onClick={() => setAllowed(true)}>
            {t("archive.allow")}
          </Button>
        </>
      ) : (
        <>
          {variants.length > 1 && (
            <NativeSelect
              label={t("archive.variant")}
              data={
                variants.includes(name)
                  ? variants
                  : [{ value: "", label: t("archive.custom"), disabled: true }, ...variants]
              }
              value={variants.includes(name) ? name : ""}
              onChange={(event) => setName(event.currentTarget.value)}
            />
          )}
          <TextInput
            label={t("archive.name")}
            description={t("archive.hint")}
            dir="auto"
            value={name}
            onChange={(event) => setName(event.currentTarget.value)}
          />
          <TextInput
            label={t("archive.years")}
            value={years}
            onChange={(event) => setYears(event.currentTarget.value)}
          />
          <TextInput
            label={t("archive.place")}
            value={place}
            onChange={(event) => setPlace(event.currentTarget.value)}
          />
          {name.trim() && (
            <div>
              <p>{t("archive.query")}</p>
              <p className={classes.form} dir="auto" style={{ whiteSpace: "pre-wrap" }}>
                {query}
              </p>
              {archiveLinks(query).map(({ id, href }) => (
                <a
                  key={id}
                  className={classes.archiveLink}
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {t(`archive.${id}`)}
                </a>
              ))}
            </div>
          )}
        </>
      )}
    </>
  );
}
