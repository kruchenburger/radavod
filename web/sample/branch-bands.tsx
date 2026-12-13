import { useLayoutEffect, useRef, useState } from "react";
import { useLanguage } from "../app/language";
import { Link } from "../app/router";
import type { BranchRow, branchThreads } from "../tree/layout/branch-index";
import { useData } from "./data";
import styles from "./branch-index.module.css";

type Threads = ReturnType<typeof branchThreads>;
type Station = NonNullable<Threads["chosen"]>;

/** Taper at either end. Each generation is a horizontal tangent of both edges. */
function band(row: BranchRow, step: number, y: number, peak: number) {
  const points = [...row.generations]
    .sort(([a], [b]) => a - b)
    .map(([n, people]) => ({
      x: (n - 0.5) * step,
      r: 2 + 16 * Math.sqrt(people.length / peak),
    }));
  const first = points.at(0),
    last = points.at(-1);
  if (!first || !last) return "";
  const tip = step * 0.46;
  const start = { x: first.x - tip, r: 0 },
    end = { x: last.x + tip, r: 0 };
  let d = `M${start.x} ${y}`,
    prev = start;
  for (const point of [
    ...points,
    end,
    ...points
      .slice()
      .reverse()
      .map(({ x, r }) => ({ x, r: -r })),
    start,
  ]) {
    const mid = (prev.x + point.x) / 2;
    d += ` C${mid} ${y - prev.r} ${mid} ${y - point.r} ${point.x} ${y - point.r}`;
    prev = point;
  }
  return d + "Z";
}

export function BranchBands({
  threads,
  last,
  name,
  branchHref,
}: {
  threads: Threads;
  last: number;
  name: string;
  branchHref: (id: string | null) => string;
}) {
  const { words } = useData();
  const { t } = useLanguage();
  const { ordered, chosen, origins, ties } = threads;
  const [active, setActive] = useState<BranchRow>();
  const [hover, setHover] = useState<BranchRow>();
  const detail = hover ?? active ?? ordered.find((row) => row.branch === chosen?.branch);
  const sheet = useRef<HTMLDivElement>(null);
  const [size, measure] = useState({ width: 0, centres: [] as number[] });
  // Long names can wrap, and fonts can arrive after the links have taken focus.
  useLayoutEffect(() => {
    const root = sheet.current;
    if (!root) return;
    const links = [...root.querySelectorAll("a")];
    const svg = root.querySelector("svg");
    const resize = () =>
      measure({
        width: svg?.clientWidth ?? 0,
        centres: links.map((link) => link.offsetTop + link.offsetHeight / 2),
      });
    const observer = new ResizeObserver(resize);
    for (const link of links) observer.observe(link);
    if (svg) observer.observe(svg);
    resize();
    return () => observer.disconnect();
  }, [ordered]);
  const step = size.width / Math.max(1, last);
  const centres = new Map(ordered.map(({ branch }, i) => [branch, size.centres[i] ?? 0]));
  const x = (n: number) => (n - 0.5) * step;
  const y = (s: Station) => centres.get(s.branch) ?? 0;
  const path = ({ from, to }: Threads["ties"][number]) => {
    const a = x(from.generation),
      b = x(to.generation);
    const mid = (a + b) / 2 + (a === b ? Math.min(28, step * 0.45) : 0);
    return `M${a} ${y(from)} C${mid} ${y(from)} ${mid} ${y(to)} ${b} ${y(to)}`;
  };
  const peak = ordered.reduce(
    (max, row) => Math.max(max, ...[...row.generations.values()].map((group) => group.length)),
    1,
  );
  const numbers = (row: BranchRow) => [...row.generations.keys()].sort((a, b) => a - b);
  const label = (number: number) => t("map.generation", { number });
  const span = detail ? numbers(detail) : [];
  const line = origins.map(path).join(" ");
  const every = Math.max(1, Math.ceil(24 / step));
  return (
    <>
      <div className={styles.scale} aria-hidden="true">
        <span>{t("map.generations")}</span>
        <div>
          {Array.from({ length: Math.ceil(last / every) }, (_, i) => 1 + i * every).map((n) => (
            <span key={n} style={{ left: x(n) }}>
              {n}
            </span>
          ))}
        </div>
      </div>
      <div className={styles.sheet} ref={sheet}>
        <svg aria-hidden="true">
          {ordered.map((row) => (
            <path
              key={row.branch ?? ""}
              d={band(row, step, centres.get(row.branch) ?? 0, peak)}
              fill={words.ink(row.branch)}
              opacity={row === detail ? 1 : 0.75}
            />
          ))}
          <g fill="none" stroke="var(--rule)" strokeWidth="1.5">
            {ties.map((tie, i) => (
              <path
                key={i}
                d={path(tie)}
                opacity={
                  tie.from.branch === detail?.branch || tie.to.branch === detail?.branch ? 1 : 0.24
                }
              />
            ))}
          </g>
          <path d={line} fill="none" stroke="var(--paper)" strokeWidth="6" />
          <path d={line} fill="none" stroke="var(--ink)" strokeWidth="3" />
          {chosen && (
            <circle
              data-chosen=""
              cx={x(chosen.generation)}
              cy={y(chosen)}
              r="7"
              stroke="var(--paper)"
              strokeWidth="2"
              fill="var(--ink)"
            />
          )}
        </svg>
        {ordered.map((row) => {
          const { branch, members, unions } = row;
          const current = chosen?.branch === branch;
          return (
            <Link
              key={branch ?? ""}
              href={branchHref(branch)}
              aria-current={current || undefined}
              onMouseEnter={() => setHover(row)}
              onMouseLeave={() => setHover(undefined)}
              onFocus={() => {
                setHover(undefined);
                setActive(row);
              }}
            >
              <b style={{ color: words.ink(branch) }}>{words.page(branch)}</b>
              <span aria-hidden="true">{members.length}</span>
              <span className={styles.said}>
                {t("people.count", { count: members.length })}. {numbers(row).map(label).join(", ")}
                . {current && chosen ? name + ", " + label(chosen.generation) + "." : null}{" "}
                {threads.direct.has(branch) ? t("tree.direct") + ". " : null}
                {unions.size > 0
                  ? t("map.unions") + " · " + [...unions].map(words.page).join(", ")
                  : null}
              </span>
            </Link>
          );
        })}
      </div>
      {detail && (
        <div className={styles.detail} data-branch-detail="" aria-hidden="true">
          <strong>{words.page(detail.branch)}</strong> ·{" "}
          {t("people.count", { count: detail.members.length })}
          {span.length > 0 && (
            <>
              {" "}
              ·{" "}
              {span.length > 1
                ? t("map.generations") + " " + span[0] + "–" + span.at(-1)
                : label(span[0] ?? 1)}
            </>
          )}
          {detail.unions.size > 0 && (
            <div>
              {t("kin.unions")} · {[...detail.unions].map(words.page).join(", ")}
            </div>
          )}
        </div>
      )}
    </>
  );
}
