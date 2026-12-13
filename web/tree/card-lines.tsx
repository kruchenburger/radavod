import { type CSSProperties, useLayoutEffect, useMemo, useState } from "react";
import type { TreePerson } from "../../src/shared/tree";
import { UnionIcon } from "../app/icons";
import classes from "./card-lines.module.css";
import type { Line, Measure } from "./layout/types";
import { cssFont, measure, rem } from "./type";
import type { Words } from "./words";

type CardLinesProps = {
  /** All of it in words, for whoever does not see where the pieces stand. */
  label: string;
  lines: Line[];
  words: Words;
  /** Null for a place and for a reference, which have no ink of their own. */
  person: TreePerson | null;
  /** The ink of the branch a reference leads to. */
  ink?: string | undefined;
  isSpouse?: boolean;
  /** How far before the name the sign of a union stands. */
  ring?: number;
};

/** A WebView can enlarge glyphs independently of rem. Compare a rendered em space with a rem
 * so the layout allows for larger type when choosing breaks and spacing rows. */
export function useCardType() {
  const [scale, setScale] = useState(1);
  useLayoutEffect(() => {
    const probe = document.createElement("span");
    probe.className = classes.probe ?? "";
    probe.style.font = cssFont("name", 16);
    probe.style.fontSize = "1rem";
    probe.textContent = "\u2003";
    document.body.append(probe);
    const read = () => {
      const { width, height } = probe.getBoundingClientRect();
      if (height > 0) setScale(Math.max(1, width / height));
    };
    read();
    const observer = new ResizeObserver(read);
    observer.observe(probe);
    return () => {
      observer.disconnect();
      probe.remove();
    };
  }, []);
  return useMemo(() => {
    const scaled: Measure = (text, style) => measure(text, style) * scale;
    return { measure: scaled, scale };
  }, [scale]);
}

/** Place rows at the layout's anchors. Within each row the browser places the actual glyphs. */
export function CardLines(props: CardLinesProps) {
  const { label, lines, words, person, ink, isSpouse = false, ring = 18 } = props;
  const own = person === null ? ink : words.ink(person.branch);
  const isUnnamed = person !== null && !words.isNamed(person);
  const first = lines[0];
  const rows = Map.groupBy(
    lines.filter((line) => line.part !== "apart"),
    (line) => line.y,
  );
  return (
    <>
      <span className={classes.said}>{label}</span>
      <span aria-hidden="true" className={classes.lines}>
        {isSpouse && first !== undefined && (
          <span className={classes.sign} style={boxOf({ ...first, x: first.x - ring })}>
            <UnionIcon />
          </span>
        )}
        {[...rows].map(([y, row]) => (
          <span key={y} className={classes.row} style={boxOf(row[0]!)}>
            {row.map((line, i) => (
              <span
                key={i}
                className={classes[line.part]}
                data-chosen={line.style === "focusDetail" || undefined}
                data-unnamed={(isUnnamed && line.part === "given") || undefined}
                style={{
                  font: cssFont(line.style, line.h),
                  ...(isInked(line) && own !== undefined ? { color: own } : {}),
                }}
              >
                {line.text}
              </span>
            ))}
          </span>
        ))}
      </span>
    </>
  );
}

const isInked = ({ part, style }: Line): boolean =>
  part === "surname" || part === "branch" || (part === "detail" && style !== "detail");

const boxOf = ({ x, y, h }: Pick<Line, "x" | "y" | "h">): CSSProperties => ({
  left: rem(x),
  top: rem(y),
  height: rem(h),
});
