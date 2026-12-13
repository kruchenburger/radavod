import { Button, Checkbox, Group, NativeSelect, Stack } from "@mantine/core";
import { useMemo, useState } from "react";
import { asRefusal, textOf } from "../access/errors";
import { useLanguage } from "../app/language";
import { journeys } from "../maps/journeys";
import { MapPanel } from "../maps/map-panel";
import { useData } from "./data";
import type { Selection } from "./journey-button";
import { kinds, usePlaces } from "./use-places";

export default function JourneyScreen({ person, branch }: Selection) {
  const { snapshot, words } = useData();
  const { t, locale } = useLanguage();
  const query = usePlaces();
  const [chosen, setChosen] = useState(branch);
  const [residences, setResidences] = useState(false);
  const [from, setFrom] = useState<number>();
  const [to, setTo] = useState<number>();
  const people = useMemo(() => new Map(snapshot.people.map((p) => [p.id, p])), [snapshot]);
  const data = query.data;
  const result = useMemo(
    () =>
      data &&
      journeys(snapshot, data, {
        ...(person ? { person } : chosen !== undefined ? { branch: chosen } : {}),
        ...(from !== undefined ? { from } : {}),
        ...(to !== undefined ? { to } : {}),
        residences,
      }),
    [snapshot, data, chosen, person, from, to, residences],
  );
  if (query.isError) return <p role="alert">{textOf(t, asRefusal(query.error))}</p>;
  if (!data || !result) return <p role="status">{t("page.loading")}</p>;
  if (data.version !== snapshot.version || data.epoch !== snapshot.epoch)
    return <p role="alert">{t("place.stale")}</p>;
  const { rows, points, years, uncertain } = result;
  const reset = () => {
    setFrom(undefined);
    setTo(undefined);
  };
  const subject = person && people.get(person);
  return (
    <Stack gap="sm" style={{ maxWidth: "64rem", margin: "auto", overflowWrap: "anywhere" }}>
      {subject ? (
        <h2>{words.name(subject)}</h2>
      ) : (
        <NativeSelect
          label={t("journey.branch")}
          value={chosen === undefined ? "" : (chosen ?? "-")}
          onChange={(e) => {
            const key = e.currentTarget.value;
            setChosen(key === "-" ? null : key || undefined);
          }}
        >
          <option value="">{t("journey.all")}</option>
          {snapshot.branches.map((b) => (
            <option key={b.id} value={b.id}>
              {words.page(b.id)}
            </option>
          ))}
          <option value="-">{words.page(null)}</option>
        </NativeSelect>
      )}
      <Checkbox
        label={t("journey.home")}
        checked={residences}
        onChange={(e) => {
          setResidences(e.currentTarget.checked);
        }}
      />
      {years && years[0] !== years[1] && (
        <Group grow>
          <label>
            {t("journey.from")} {from ?? years[0]}
            <input
              style={{ width: "100%" }}
              type="range"
              min={years[0]}
              max={years[1]}
              value={from ?? years[0]}
              onChange={(e) => setFrom(Math.min(e.currentTarget.valueAsNumber, to ?? years[1]))}
            />
          </label>
          <label>
            {t("journey.to")} {to ?? years[1]}
            <input
              style={{ width: "100%" }}
              type="range"
              min={years[0]}
              max={years[1]}
              value={to ?? years[1]}
              onChange={(e) => setTo(Math.max(e.currentTarget.valueAsNumber, from ?? years[0]))}
            />
          </label>
          <Button variant="subtle" onClick={reset}>
            {t("journey.reset")}
          </Button>
        </Group>
      )}
      <p>{t("journey.about")}</p>
      {points.length > 0 && <MapPanel points={points} />}
      {rows.length === 0 ? (
        <p>{t("journey.empty")}</p>
      ) : (
        <ol>
          {rows.map((row) => {
            const who = people.get(row.person);
            if (!who) return null;
            const { event, point, year } = row;
            return (
              <li key={event.id + "/" + who.id} style={{ marginBlock: "0.75rem" }}>
                <strong>
                  {event.date?.text || t("place.undated")} ·{" "}
                  {event.name[locale] || t("place.unnamed")}
                </strong>
                {event.affiliation && ", " + event.affiliation}
                <div>
                  {words.name(who)} ·{" "}
                  <span style={{ color: words.ink(who.branch) }}>{words.page(who.branch)}</span> ·{" "}
                  {t(kinds.get(event.kind) ?? "place.other")}
                </div>
                {!event.main && <span>{t("record.older")} · </span>}
                {uncertain.has(row) && <span>{t("journey.uncertain")}</span>}
                {(!event.main || !point || year === null) && <span> {t("journey.list")}</span>}
              </li>
            );
          })}
        </ol>
      )}
    </Stack>
  );
}
