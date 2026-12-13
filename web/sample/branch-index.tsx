import { JourneyButton } from "./journey-button";
import { useEffect, useMemo, useRef, type KeyboardEvent } from "react";
import { useLanguage } from "../app/language";
import { Link, cameBack } from "../app/router";
import { branchIndex, type BranchRow } from "../tree/layout/branch-index";
import { kinOf } from "../tree/layout/kin";
import { useData } from "./data";
import { rememberTree } from "./last-tree";
import { Modes } from "./modes";
import { type BranchesPlace, branchesPlace, hrefOf } from "./places";
import styles from "./branch-index.module.css";

function move(event: KeyboardEvent<HTMLElement>) {
  if (
    event.altKey ||
    event.ctrlKey ||
    event.metaKey ||
    event.shiftKey ||
    event.nativeEvent.isComposing
  )
    return;
  const step = ["ArrowDown", "ArrowRight"].includes(event.key)
    ? 1
    : ["ArrowUp", "ArrowLeft"].includes(event.key)
      ? -1
      : 0;
  if (!step) return;
  const links = Array.from(event.currentTarget.querySelectorAll("a"));
  const at = links.findIndex((link) => link === event.target);
  if (at < 0) return;
  event.preventDefault();
  links[at + step]?.focus();
}

export function BranchIndex({ place }: { place: BranchesPlace }) {
  const { snapshot, words, line, start } = useData();
  const { t } = useLanguage();
  const { rows, last } = useMemo(() => branchIndex(snapshot, line), [snapshot, line]);
  const person = place.person ?? start;
  const chosen = kinOf(snapshot).person(person);
  const open = place.as === "members" ? rows.get(place.branch) : undefined;
  const nav = useRef<HTMLElement>(null);
  const address = hrefOf(place);
  // Back from a branch returns to its row even when the chosen person belongs elsewhere.
  const previous = useRef<BranchRow | undefined>(undefined);
  useEffect(() => {
    rememberTree(address);
    const links = nav.current?.querySelectorAll("a");
    const back = previous.current;
    previous.current = open;
    const target =
      cameBack() && back && open === undefined
        ? links?.[Array.from(rows.values()).indexOf(back)]
        : undefined;
    const focus = target ?? nav.current?.querySelector<HTMLElement>("[aria-current]") ?? links?.[0];
    if (!cameBack()) window.scrollTo(0, 0);
    focus?.focus({ preventScroll: true });
    focus?.scrollIntoView?.({ block: "nearest" });
  }, [open, rows, address]);
  if (!chosen) return null;

  const branchHref = (branch: string | null) =>
    hrefOf(branchesPlace({ as: "members", person, branch }));
  const own = rows.get(chosen.branch);
  const generation = Array.from(own?.generations ?? []).find(([, members]) =>
    members.includes(chosen),
  )?.[0];
  const scale = Array.from({ length: Math.min(10, last) }, (_, i) => i + 1);
  const label = (number: number) => t("map.generation", { number });
  return (
    <article className={styles.book}>
      <header className={styles.head}>
        <h1>{t("view.branches")}</h1>
        <span>
          {t("people.count", { count: snapshot.people.length })},{" "}
          {t("branches.count", { count: snapshot.branches.length })}
        </span>
        <JourneyButton branch={open?.branch} />
        <Modes as={open ? "members" : "overview"} person={person} />
      </header>
      {open ? (
        <div className={styles.intro}>
          <h2 style={{ color: words.ink(open.branch) }}>{words.page(open.branch)}</h2>
          {t("people.count", { count: open.members.length })}
        </div>
      ) : (
        <div className={styles.intro}>
          <Link href={hrefOf({ screen: "person", person })}>{words.name(chosen)}</Link>
          <span> {words.page(chosen.branch)}</span>
          {generation !== undefined && <span>{label(generation)}</span>}
        </div>
      )}
      {open && open.unions.size > 0 && (
        <div className={styles.related}>
          {t("map.unions")}
          {[...open.unions].map((id) => (
            <Link key={id} href={branchHref(id)}>
              {words.page(id)}
            </Link>
          ))}
        </div>
      )}
      <nav
        data-index=""
        ref={nav}
        onKeyDown={move}
        aria-label={open ? words.page(open.branch) : t("list.branches")}
      >
        {open ? (
          <Members row={open} person={person} />
        ) : (
          <>
            <div className={styles.columns} aria-hidden="true">
              <span>{t("list.branches")}</span>
              <span>
                {t("map.generations")}
                {last <= 10 && (
                  <span className={styles.track}>
                    {scale.map((n) => (
                      <span key={n}>{n}</span>
                    ))}
                  </span>
                )}
              </span>
              <span>{t("map.unions")}</span>
            </div>
            {[...rows.values()].map(({ branch, members, generations, unions }) => {
              const current = branch === chosen.branch;
              const occupied = [...generations.keys()].sort((a, b) => a - b);
              return (
                <Link
                  key={branch ?? ""}
                  href={branchHref(branch)}
                  className={styles.row}
                  aria-current={current || undefined}
                >
                  <span className={styles.title}>
                    <b style={{ color: words.ink(branch) }}>{words.page(branch)}</b>
                    <span aria-hidden="true">{members.length}</span>
                  </span>
                  <span className={styles.said}>
                    {t("people.count", { count: members.length })}. {occupied.map(label).join(", ")}
                    .{" "}
                    {current && generation !== undefined
                      ? words.name(chosen) + ", " + label(generation)
                      : null}
                  </span>
                  <span className={styles.track} aria-hidden="true">
                    {last <= 10
                      ? scale.map((n) => (
                          <span
                            key={n}
                            data-present={generations.has(n) || undefined}
                            data-chosen={(current && generation === n) || undefined}
                          >
                            {current && generation === n ? n : null}
                          </span>
                        ))
                      : occupied.join(", ")}
                  </span>
                  <span className={styles.unions}>
                    {unions.size > 0 && (
                      <span className={styles.unionLabel}>{t("kin.unions")} · </span>
                    )}
                    {[...unions].map(words.page).join(", ")}
                  </span>
                </Link>
              );
            })}
          </>
        )}
      </nav>
      <p className={styles.keys}>{t("map.keys")}</p>
    </article>
  );
}

function Members({ row, person }: { row: BranchRow; person: string }) {
  const { snapshot, line, words } = useData();
  const { t } = useLanguage();
  const direct = kinOf(snapshot).lineOf(line);
  return [...row.generations]
    .sort(([a], [b]) => a - b)
    .map(([number, people]) => (
      <section key={number} className={styles.group}>
        <h3>{t("map.generation", { number })}</h3>
        <ul>
          {people.map((one) => (
            <li key={one.id}>
              <Link
                href={hrefOf({ screen: "person", person: one.id })}
                aria-current={person === one.id || undefined}
              >
                <span>
                  {direct.has(one.id) ? (
                    <strong>
                      {words.name(one)}
                      <span className={styles.said}> {t("card.direct")}</span>
                    </strong>
                  ) : (
                    words.name(one)
                  )}
                </span>
                <span>{words.years(one)}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    ));
}
