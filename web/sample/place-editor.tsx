import { MapPanel } from "../maps/map-panel";
import { Button, Group, Modal, NativeSelect, Stack, TextInput } from "@mantine/core";
import { useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import type { placesResponse } from "../../src/shared/place-view";
import { languageSchema } from "../../src/shared/values";
import { textOf } from "../access/errors";
import { call } from "../access/session";
import { useLanguage } from "../app/language";
import { useData } from "./data";

type View = ReturnType<typeof placesResponse.parse>;
type Place = View["places"][number];
type Props = { person: string; event?: string; place?: string; view: View };

export function PlaceEditor(props: Props) {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  const title = t(props.event ? "place.change" : "place.entry");
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        {title}
      </Button>
      {open && (
        <Modal opened title={title} onClose={() => setOpen(false)} withCloseButton={false}>
          <Edit {...props} close={() => setOpen(false)} />
        </Modal>
      )}
    </>
  );
}

function Edit({ person, event, place, view, close }: Props & { close: () => void }) {
  const client = useQueryClient();
  const { t } = useLanguage();
  const { snapshot, words } = useData();
  const [seen] = useState(view);
  const original = seen.places.find((one) => one.id === place);
  const [mode, setMode] = useState(original ? "edit" : "new");
  const [kind, setKind] = useState("residence");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const one = snapshot.people.find((p) => p.id === person);
  const main = (kind === "birth" || kind === "death") && one?.[kind] != null;
  const affected = new Set(seen.events.filter((e) => e.place === place).flatMap((e) => e.people));
  const people = snapshot.people
    .filter((p) => affected.has(p.id))
    .map(words.name)
    .join(", ");
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const data = new FormData(e.currentTarget);
    const field = (key: string) => String(data.get(key) ?? "").trim();
    const lat = field("lat").replace(",", ".");
    const lon = field("lon").replace(",", ".");
    const point = lat || lon ? { lat: Number(lat), lon: Number(lon) } : null;
    if (point && (!lat || !lon || !(Math.abs(point.lat) <= 90 && Math.abs(point.lon) <= 180))) {
      setError(t("place.invalid"));
      return;
    }
    const rows = (key: string) =>
      data.getAll(key).map((value, i) => ({
        value: String(value),
        from: data.getAll(key + "-from")[i],
        to: data.getAll(key + "-to")[i],
      }));
    const details = {
      names: rows("text").map(({ value, ...period }, i) => ({
        text: value,
        language: data.getAll("language")[i],
        ...period,
      })),
      affiliations: rows("area").map(({ value, ...period }) => ({ name: value, ...period })),
      coordinates: point,
    };
    const body =
      mode === "edit"
        ? { action: "edit", id: place, place: details }
        : {
            action: "record",
            person,
            event: event ? { id: event } : main ? { main: kind } : { kind, date: field("date") },
            place: mode === "reuse" ? field("chosen") : mode === "detach" ? null : details,
          };
    setBusy(true);
    const answer = await call("POST", "/api/places", {
      epoch: seen.epoch,
      version: seen.version,
      ...body,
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
    <form onSubmit={(e) => void save(e)}>
      <Stack gap="sm" style={{ overflowWrap: "anywhere" }}>
        {!event && (
          <>
            <NativeSelect
              label={t("record.kind")}
              value={kind}
              onChange={(e) => setKind(e.currentTarget.value)}
              data={[
                { value: "residence", label: t("place.residence") },
                { value: "emigration", label: t("place.emigration") },
                { value: "birth", label: t("record.birth") },
                { value: "death", label: t("record.death") },
                { value: "burial", label: t("place.burial") },
                { value: "service", label: t("place.service") },
              ]}
            />
            {main ? (
              <p>{one?.[kind]?.text}</p>
            ) : (
              <TextInput name="date" label={t("record.date")} maxLength={120} />
            )}
          </>
        )}
        <NativeSelect
          label={t("place.mode")}
          value={mode}
          onChange={(e) => {
            setMode(e.currentTarget.value);
            setError(undefined);
          }}
          data={[
            { value: "new", label: t("place.new") },
            ...(seen.places.length ? [{ value: "reuse", label: t("place.reuse") }] : []),
            ...(original ? [{ value: "edit", label: t("place.edit") }] : []),
            ...(event ? [{ value: "detach", label: t("place.detach") }] : []),
          ]}
        />
        {mode === "edit" && <p>{t("place.shared", { people })}</p>}
        {mode === "detach" ? (
          <p>{t("place.detachHint")}</p>
        ) : mode === "reuse" ? (
          <Choose places={seen.places} />
        ) : (
          <Details key={mode} original={mode === "edit" ? original : undefined} />
        )}
        {error && <p role="alert">{error}</p>}
        <Button type="submit" loading={busy}>
          {t("edit.save")}
        </Button>
        <Button variant="subtle" disabled={busy} onClick={close}>
          {t("account.cancel")}
        </Button>
      </Stack>
    </form>
  );
}

function Choose({ places }: { places: Place[] }) {
  const { t } = useLanguage();
  const [search, setSearch] = useState("");
  const options = places
    .map(({ id, names, affiliations, coordinates }) => ({
      value: id,
      label:
        [
          ...names.map((n) => n.text),
          ...affiliations.map((a) => a.name),
          coordinates && [coordinates.lat, coordinates.lon].join(", "),
        ]
          .filter(Boolean)
          .join(" · ") || t("place.unnamed"),
    }))
    .filter(({ label }) => label.toLowerCase().includes(search.trim().toLowerCase()));
  return (
    <>
      <TextInput
        label={t("place.search")}
        description={t("place.local")}
        value={search}
        onChange={(e) => setSearch(e.currentTarget.value)}
      />
      <NativeSelect
        name="chosen"
        label={t("place.choose")}
        required
        withAsterisk={false}
        data={options}
      />
    </>
  );
}

function Details({ original }: { original: Place | undefined }) {
  const { t, locale } = useLanguage();
  const [lat, setLat] = useState(String(original?.coordinates?.lat ?? ""));
  const [lon, setLon] = useState(String(original?.coordinates?.lon ?? ""));
  const [points, setPoints] = useState(original?.coordinates ? [original.coordinates] : []);
  const [names, setNames] = useState<{ key: number; name: Place["names"][number] | undefined }[]>(
    () =>
      original?.names.length
        ? original.names.map((name, key) => ({ key, name }))
        : [{ key: 0, name: undefined }],
  );
  const [areas, setAreas] = useState<
    { key: number; area: Place["affiliations"][number] | undefined }[]
  >(() => original?.affiliations.map((area, key) => ({ key, area })) ?? []);
  const next = (rows: { key: number }[]) => (rows.at(-1)?.key ?? -1) + 1;
  return (
    <>
      <p>{t("place.hint")}</p>
      {names.map(({ key, name }) => (
        <Stack key={key} gap="xs">
          <TextInput
            label={t("place.name")}
            required
            withAsterisk={false}
            name="text"
            defaultValue={name?.text}
            maxLength={300}
          />
          <NativeSelect
            name="language"
            label={t("edit.language")}
            defaultValue={name?.language ?? locale}
            data={languageSchema.options.map((value) => ({ value, label: t(`name.${value}`) }))}
          />
          <Period prefix="text" period={name?.period} />
          {names.length > 1 && (
            <Button
              variant="subtle"
              onClick={() => setNames(names.filter((row) => row.key !== key))}
            >
              {t("place.remove")}
            </Button>
          )}
        </Stack>
      ))}
      {names.length < 50 && (
        <Button
          variant="outline"
          onClick={() => setNames([...names, { key: next(names), name: undefined }])}
        >
          {t("place.more")}
        </Button>
      )}
      {areas.map(({ key, area }) => (
        <Stack key={key} gap="xs">
          <TextInput
            label={t("place.affiliation")}
            required
            withAsterisk={false}
            name="area"
            defaultValue={area?.name}
            maxLength={300}
          />
          <Period prefix="area" period={area?.period} />
          <Button variant="subtle" onClick={() => setAreas(areas.filter((row) => row.key !== key))}>
            {t("place.remove")}
          </Button>
        </Stack>
      ))}
      {areas.length < 50 && (
        <Button
          variant="outline"
          onClick={() => setAreas([...areas, { key: next(areas), area: undefined }])}
        >
          {t("place.addArea")}
        </Button>
      )}
      <Group grow>
        <TextInput
          name="lat"
          label={t("place.lat")}
          value={lat}
          onChange={(e) => setLat(e.currentTarget.value)}
        />
        <TextInput
          name="lon"
          label={t("place.lon")}
          value={lon}
          onChange={(e) => setLon(e.currentTarget.value)}
        />
      </Group>
      <MapPanel
        points={points}
        pick={(point) => {
          setLat(String(point.lat));
          setLon(String(point.lon));
          setPoints([point]);
        }}
      />
    </>
  );
}

function Period({
  prefix,
  period,
}: {
  prefix: string;
  period: Place["names"][number]["period"] | undefined;
}) {
  const { t } = useLanguage();
  return (
    <Group grow>
      <TextInput
        name={prefix + "-from"}
        label={t("place.from")}
        maxLength={120}
        defaultValue={period?.from?.text}
      />
      <TextInput
        name={prefix + "-to"}
        label={t("place.to")}
        maxLength={120}
        defaultValue={period?.to?.text}
      />
    </Group>
  );
}
