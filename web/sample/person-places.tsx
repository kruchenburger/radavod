import { kinds, usePlaces } from "./use-places";
import { JourneyButton } from "./journey-button";
import { useId } from "react";
import { sortKey } from "../../src/kernel/fuzzy-date";
import { asRefusal, textOf } from "../access/errors";
import { useLanguage } from "../app/language";
import { useData } from "./data";
import classes from "./person-screen.module.css";
import { PlaceEditor } from "./place-editor";

export function PersonPlaces({ person }: { person: string }) {
  const { snapshot, mayEdit, citations } = useData();
  const { locale, t } = useLanguage();
  const heading = useId();
  const query = usePlaces();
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
      {stops.length > 0 && <JourneyButton person={person} />}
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
            {citations
              ?.filter((c) => c.event === id && c.person === person)
              .map(({ title, detail }, index) => (
                <span key={index} className={classes.citation}>
                  {t("record.source")} · {title}, {detail}
                </span>
              ))}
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
