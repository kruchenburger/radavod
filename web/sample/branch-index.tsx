import { BranchBands } from "./branch-bands";
import { JourneyButton } from "./journey-button";
import { useEffect, useMemo, useRef, type KeyboardEvent } from "react";
import { useLanguage } from "../app/language";
import { Link, cameBack } from "../app/router";
import { branchIndex, branchThreads, type BranchRow } from "../tree/layout/branch-index";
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
  const threads = useMemo(() => branchThreads(snapshot, rows, person), [snapshot, rows, person]);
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
      cameBack() && back && open === undefined ? links?.[threads.ordered.indexOf(back)] : undefined;
    const focus = target ?? nav.current?.querySelector<HTMLElement>("[aria-current]") ?? links?.[0];
    if (!cameBack()) window.scrollTo(0, 0);
    focus?.focus({ preventScroll: true });
    focus?.scrollIntoView?.({ block: "nearest" });
  }, [open, threads, address]);
  if (!chosen) return null;

  const branchHref = (branch: string | null) =>
    hrefOf(branchesPlace({ as: "members", person, branch }));
  const generation = threads.chosen?.generation;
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
          <Link href={hrefOf({ screen: "list", person }) + "#page-" + (open.branch ?? "none")}>
            {t("view.list")}
          </Link>
        </div>
      ) : (
        <div className={styles.intro}>
          <Link href={hrefOf({ screen: "person", person })}>{words.name(chosen)}</Link>
          <span> {words.page(chosen.branch)}</span>
          {generation !== undefined && <span>{label(generation)}</span>}
          <span className={styles.direct}>{t("tree.direct")}</span>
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
          <BranchBands
            threads={threads}
            last={last}
            branchHref={branchHref}
            name={words.name(chosen)}
          />
        )}
      </nav>
      <p className={styles.keys}>{t("map.keys")}</p>
    </article>
  );
}

function Members({ row, person }: { row: BranchRow; person: string }) {
  const { snapshot, words } = useData();
  const { t } = useLanguage();
  const direct = kinOf(snapshot).lineOf(person);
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
