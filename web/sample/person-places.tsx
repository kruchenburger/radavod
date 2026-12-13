import { useQuery } from "@tanstack/react-query";
import { useId } from "react";
import { sortKey } from "../../src/kernel/fuzzy-date";
import { placesResponse } from "../../src/shared/place-view";
import { SAMPLE_PLACES } from "../../src/shared/sample-path";
import { asRefusal, textOf } from "../access/errors";
import { read } from "../access/session";
import { useLanguage } from "../app/language";
import type { Key } from "../i18n/t";
import { useData } from "./data";
import classes from "./person-screen.module.css";
import { inFamily } from "./places";
import { PlaceEditor } from "./place-editor";

const kinds = new Map<string, Key>([
  ["birth", "record.birth"],
  ["death", "record.death"],
  ["baptism", "place.baptism"],
  ["wedding", "place.wedding"],
  ["divorce", "place.divorce"],
  ["residence", "place.residence"],
  ["service", "place.service"],
  ["occupation", "place.occupation"],
  ["emigration", "place.emigration"],
  ["repression", "place.repression"],
  ["burial", "place.burial"],
]);

export function PersonPlaces({ person }: { person: string }) {
  const { snapshot, mayEdit } = useData();
  const { locale, t } = useLanguage();
  const heading = useId();
  const path = inFamily() ? "/api/places" : SAMPLE_PLACES;
  const query = useQuery({
    queryKey: ["places", path, snapshot.epoch, snapshot.version],
    queryFn: () => read(path, placesResponse),
    gcTime: 0,
    retry: false,
  });
  if (query.isError) return <p role="alert">{textOf(t, asRefusal(query.error))}</p>;
  if (query.isPending) return <p role="status">{t("page.loading")}</p>;
  const { epoch, version, events } = query.data;
  if (epoch !== snapshot.epoch || version !== snapshot.version)
    return <p role="alert">{t("place.stale")}</p>;
  const day = ({ date }: (typeof events)[number]) => (date && sortKey(date)) ?? Infinity;
  const stops = events
    .filter((event) => event.people.includes(person))
    .sort((a, b) => day(a) - day(b));
  if (!stops.length && !mayEdit) return null;
  return (
    <section className={classes.places} aria-labelledby={heading}>
      <h2 id={heading}>{t("card.places")}</h2>
      <ol>
        {stops.map(({ id, date, kind, main, name, affiliation, place, people }) => (
          <li key={id}>
            <span className={classes.kind}>{date?.text || t("place.undated")}</span>
            <span>
              {t(kinds.get(kind) ?? "place.other")}
              {!main && <> · {t("record.older")}</>}
            </span>
            <span className={classes.where}>
              {name[locale] || t("place.unnamed")}
              {affiliation && <span className={classes.kind}>, {affiliation}</span>}
            </span>
            {mayEdit && (
              <PlaceEditor
                person={people[0] ?? person}
                event={id}
                place={place}
                view={query.data}
              />
            )}
          </li>
        ))}
      </ol>
      {mayEdit && <PlaceEditor key={person} person={person} view={query.data} />}
    </section>
  );
}
