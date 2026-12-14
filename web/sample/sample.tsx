import { useQuery } from "@tanstack/react-query";
import { lazy, useEffect, useMemo, useState } from "react";
import { read, sessionQuery } from "../access/session";
import { treeSnapshotSchema, type TreeSample, type TreeSnapshot } from "../../src/shared/tree";
import { useLanguage } from "../app/language";
import { Message } from "../app/message";
import { go } from "../app/router";
import { kinOf } from "../tree/layout/kin";
import { loadFonts } from "../tree/type";
import { wordsOf } from "../tree/words";
import { DataContext, sampleQuery, useData } from "./data";

import { FanScreen } from "./fan-screen";
import { Frame } from "./frame";
import { GenerationsScreen } from "./generations-screen";
import { PagesScreen } from "./pages-screen";
import { inFamily, hrefOf, type Place, treePlace } from "./places";
import { TreeScreen } from "./tree-screen";

// The person page also brings in archive search, editing and trash controls.
// The empty private tree needs the form without a person page.
const FamilySheet = lazy(() => import("./family-sheet"));
const PersonScreen = lazy(async () => ({
  default: (await import("./person-screen")).PersonScreen,
}));
const PersonForm = lazy(async () => ({ default: (await import("./person-form")).PersonForm }));

/** Private records live only while a signed-in member has a tree screen open. */
export function FamilyTree({ place }: { place: Place }) {
  const { t } = useLanguage();
  const session = useQuery(sessionQuery);
  const tree = useQuery({
    queryKey: ["family-tree", session.data?.member],
    enabled: !!session.data,
    queryFn: () => read("/api/tree", treeSnapshotSchema),
    gcTime: 0,
    retry: false,
    networkMode: "always",
  });
  const snapshot = tree.data;
  const ready = useFonts(snapshot);
  const out =
    session.data === null || (tree.error as { code?: string } | null)?.code === "unauthorized";
  useEffect(() => {
    if (out) go("/sign-in", "replace");
  }, [out]);
  if (out) return null;
  if (session.isError || tree.isError)
    return (
      <Frame place={place} sample={null}>
        <Message
          text={t("health.unreachable")}
          action={{ label: t("page.reload"), onClick: () => window.location.reload() }}
          isProblem
        />
      </Frame>
    );
  if (!session.data || !snapshot || !ready)
    return (
      <Frame place={place} sample={null}>
        <Message text={t("tree.loading")} />
      </Frame>
    );
  const start =
    snapshot.people.find((one) => one.id === session.data?.person)?.id ?? snapshot.people[0]?.id;
  if (!start)
    return (
      <Frame place={place} sample={null}>
        {session.data.mayEdit && <PersonForm snapshot={snapshot} person={null} />}
        <Message
          text={t("tree.empty")}
          {...(session.data.mayImport
            ? { action: { label: t("import.title"), onClick: () => go("/import") } }
            : {})}
        />
      </Frame>
    );
  return (
    <Screens
      place={place}
      mayEdit={session.data.mayEdit}
      sample={{ snapshot, start, line: start }}
    />
  );
}

/** The invented family: every screen of the tree, read only. */
export function Sample({ place }: { place: Place }) {
  const { t } = useLanguage();
  const { data, isError } = useQuery(sampleQuery);
  const areFontsReady = useFonts(data?.snapshot);
  if (isError || data === null) {
    const text = t(isError ? "health.unreachable" : "health.broken");
    const reload = { label: t("page.reload"), onClick: () => window.location.reload() };
    return (
      <Frame place={place} sample={null}>
        <Message text={text} action={reload} isProblem />
      </Frame>
    );
  }
  if (data === undefined || !areFontsReady) {
    return (
      <Frame place={place} sample={null}>
        <Message text={t("tree.loading")} />
      </Frame>
    );
  }
  return <Screens place={place} sample={data} />;
}

function Screens({
  place,
  sample,
  mayEdit = false,
}: {
  place: Place;
  sample: TreeSample;
  mayEdit?: boolean;
}) {
  const { t, locale } = useLanguage();
  const { snapshot, start, line, citations } = sample;
  const words = useMemo(() => wordsOf(snapshot, locale), [snapshot, locale]);
  const data = useMemo(
    () => ({ snapshot, start, line, words, mayEdit, citations }),
    [snapshot, start, line, words, mayEdit, citations],
  );
  const person = "person" in place ? place.person : null;
  const one = person === null ? undefined : kinOf(snapshot).person(person);
  const isUnknown = person !== null && one === undefined;

  const name = one === undefined ? null : words.name(one);
  let title = name ?? t(titles[place.screen]);
  // The map may have a chosen person and is still the map.
  if (place.screen === "branches" && !isUnknown)
    title = t(place.as === "fan" ? "fan.open" : "view.branches");
  if (place.screen === "list" && name !== null) title = `${name}, ${t("view.list")}`;
  if (place.screen === "generations" && name !== null) title = `${name}, ${t("view.generations")}`;
  useEffect(() => {
    document.title = t("app.title", { page: inFamily() ? t("view.around") : title });
    return () => {
      document.title = t("app.name");
    };
  }, [t, title]);

  return (
    <DataContext value={data}>
      <Frame
        place={place}
        sample={sample}
        isSheet={place.screen === "branches" && place.as === "fan" && !isUnknown}
      >
        {isUnknown ? (
          <Message
            text={t("person.unknown")}
            action={{ label: t("card.back"), onClick: () => go(hrefOf(treePlace(null))) }}
          />
        ) : (
          <Screen place={place} />
        )}
      </Frame>
    </DataContext>
  );
}

const titles = {
  tree: "view.around",
  generations: "view.generations",
  branches: "view.branches",
  person: "person.unknown",
  list: "view.list",
} as const;

function Screen({ place }: { place: Place }) {
  const { start } = useData();
  switch (place.screen) {
    case "tree":
      return <TreeScreen place={{ ...place, person: place.person ?? start }} />;
    case "generations":
      return place.whole ? (
        <FamilySheet person={place.person ?? start} />
      ) : (
        <GenerationsScreen person={place.person ?? start} />
      );
    case "branches":
      return place.as === "fan" ? (
        <FanScreen place={place} />
      ) : (
        <ToPages person={place.person ?? start} branch={place.branch} />
      );
    case "person":
      return <PersonScreen key={place.person} person={place.person} />;
    case "list":
      return <PagesScreen person={place.person} />;
  }
}

/** Widths of names are measured, so the fonts come before the tree. */
function useFonts(snapshot: TreeSnapshot | undefined): boolean {
  const [isReady, setReady] = useState(false);
  useEffect(() => {
    if (snapshot === undefined) return undefined;
    let isGone = false;
    const letters = JSON.stringify([snapshot.people, snapshot.branches]);
    void loadFonts(letters).then(() => {
      if (!isGone) setReady(true);
    });
    return () => {
      isGone = true;
    };
  }, [snapshot]);
  return isReady;
}

/** Old links to a page or a level of the map still open the pages. */
function ToPages({ person, branch }: { person: string; branch: string | null }) {
  useEffect(() => {
    go(hrefOf({ screen: "list", person }) + (branch === null ? "" : `#page-${branch}`), "replace");
  }, [person, branch]);
  return null;
}
