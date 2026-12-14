import { useLayoutEffect, useRef } from "react";
import { Link } from "../app/router";
import { hrefOf } from "./places";
import { useLanguage } from "../app/language";
import { Lines } from "../tree/lines";
import { rem } from "../tree/type";
import { wholeFamily } from "../tree/layout/whole-family";
import { GenerationsScreen, PersonCard, type WindowProps } from "./generations-screen";
import styles from "./family-sheet.module.css";

const sheet = { place: wholeFamily, Window: SheetWindow };
export default function FamilySheet({ person }: { person: string }) {
  return <GenerationsScreen person={person} sheet={sheet} />;
}

type Point = { x: number; y: number };
function gesture(points: Map<number, Point>) {
  const [a, b] = points.values();
  if (!a) return null;
  return b
    ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, distance: Math.hypot(a.x - b.x, a.y - b.y) }
    : { ...a, distance: 0 };
}

function SheetWindow({ layout, words, hint }: WindowProps) {
  const { t } = useLanguage();
  const frame = useRef<HTMLDivElement>(null);
  const drawing = useRef<HTMLDivElement>(null);
  const percent = useRef<HTMLSpanElement>(null);
  const controls = useRef<{
    zoom: (factor: number) => void;
    center: () => void;
    fit: () => void;
  } | null>(null);

  // Only the transform changes during a gesture. Never reconcile the cards on pointer movement.
  useLayoutEffect(() => {
    const box = frame.current!,
      paper = drawing.current!,
      level = percent.current!;
    const chosen = layout.cards.find((c) => c.key === layout.focus)!;
    const pointers = new Map<number, Point>();
    let x = 0,
      y = 0,
      z = 1,
      unit = 1,
      dragged = false,
      raf = 0;
    const middle = () => ({ x: box.clientWidth / 2, y: box.clientHeight / 2 });
    const fitScale = () =>
      Math.min(
        1,
        box.clientWidth / (layout.width * unit),
        box.clientHeight / (layout.height * unit),
      );
    const paint = () => {
      const mid = middle();
      x = Math.min(mid.x, Math.max(mid.x - layout.width * unit * z, x));
      y = Math.min(mid.y, Math.max(mid.y - layout.height * unit * z, y));
      paper.style.transform = "translate(" + x + "px," + y + "px) scale(" + z + ")";
      const value = Math.round(z * 100) + "%";
      if (level.textContent !== value) level.textContent = value;
    };
    const draw = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(paint);
    };
    const center = () => {
      unit = Number.parseFloat(getComputedStyle(box).fontSize) / 16 || 1;
      paper.style.setProperty("--print-width", String(layout.width * unit) + "px");
      paper.style.setProperty("--print-height", String(layout.height * unit) + "px");
      const mid = middle();
      x = mid.x - (chosen.x + chosen.w / 2) * unit * z;
      y = mid.y - (chosen.y + chosen.h / 2) * unit * z;
      paint();
    };
    const showSelected = () => {
      // After fitting a wide sheet, bring the name back to reading size.
      z = Math.max(1, z);
      center();
    };
    const fit = () => {
      z = fitScale();
      x = (box.clientWidth - layout.width * unit * z) / 2;
      y = (box.clientHeight - layout.height * unit * z) / 2;
      paint();
    };
    const zoom = (factor: number, at = middle()) => {
      const next = Math.max(fitScale(), Math.min(4, z * factor));
      x = at.x + ((x - at.x) * next) / z;
      y = at.y + ((y - at.y) * next) / z;
      z = next;
      draw();
    };
    controls.current = { zoom, center: showSelected, fit };
    const local = (event: MouseEvent) => {
      const r = box.getBoundingClientRect();
      return { x: event.clientX - r.left, y: event.clientY - r.top };
    };
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      zoom(Math.exp(-e.deltaY * (e.deltaMode ? 0.04 : 0.002)), local(e));
    };
    const down = (e: PointerEvent) => {
      if (e.button !== 0) return;
      if (!pointers.size) dragged = false;
      pointers.set(e.pointerId, local(e));
      if (pointers.size > 1) dragged = true;
      (e.target as Element).setPointerCapture(e.pointerId);
    };
    const move = (e: PointerEvent) => {
      const old = gesture(pointers);
      if (!old || !pointers.has(e.pointerId)) return;
      const prev = pointers.get(e.pointerId)!;
      const point = local(e);
      if (!dragged && Math.hypot(prev.x - point.x, prev.y - point.y) < 4) return;
      dragged = true;
      pointers.set(e.pointerId, point);
      const now = gesture(pointers)!;
      if (old.distance && now.distance) zoom(now.distance / old.distance, old);
      x += now.x - old.x;
      y += now.y - old.y;
      draw();
    };
    const up = (e: PointerEvent) => {
      pointers.delete(e.pointerId);
    };
    const click = (e: MouseEvent) => {
      if (dragged && e.detail) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    const key = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      switch (e.key) {
        case "ArrowUp":
          y += 80;
          break;
        case "ArrowDown":
          y -= 80;
          break;
        case "ArrowLeft":
          x += 80;
          break;
        case "ArrowRight":
          x -= 80;
          break;
        case "+":
        case "=":
          zoom(1.25);
          break;
        case "-":
          zoom(0.8);
          break;
        case "Home":
          showSelected();
          break;
        default:
          return;
      }
      e.preventDefault();
      draw();
    };
    const focus = (event: FocusEvent) => {
      if (
        !(event.target instanceof HTMLElement) ||
        event.target === box ||
        !event.target.matches(":focus-visible")
      )
        return;
      const r = event.target.getBoundingClientRect(),
        b = box.getBoundingClientRect();
      x += b.left + (b.width - r.width) / 2 - r.left;
      y += b.top + (b.height - r.height) / 2 - r.top;
      paint();
    };
    const observer = new ResizeObserver(center);
    observer.observe(box);
    center();
    box.focus({ preventScroll: true });
    const events = new AbortController();
    const signal = events.signal;
    box.addEventListener("dragstart", (e) => e.preventDefault(), { signal });
    box.addEventListener("wheel", wheel, { passive: false, signal });
    box.addEventListener("pointerdown", down, { signal });
    box.addEventListener("pointermove", move, { signal });
    box.addEventListener("pointerup", up, { signal });
    box.addEventListener("pointercancel", up, { signal });
    box.addEventListener("click", click, { capture: true, signal });
    box.addEventListener("keydown", key, { signal });
    box.addEventListener("focusin", focus, { signal });
    return () => {
      events.abort();
      observer.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [layout]);
  return (
    <>
      <Link
        className={styles.skip}
        href={hrefOf({
          screen: "list",
          person: layout.cards.find((c) => c.key === layout.focus)!.person,
        })}
      >
        {t("view.list")}
      </Link>
      <div className={styles.controls}>
        <button
          type="button"
          aria-label={t("sheet.out")}
          onClick={() => controls.current?.zoom(0.8)}
        >
          −
        </button>
        <span ref={percent} aria-live="polite" />
        <button
          type="button"
          aria-label={t("sheet.in")}
          onClick={() => controls.current?.zoom(1.25)}
        >
          +
        </button>
        <button type="button" onClick={() => controls.current?.center()}>
          {t("sheet.center")}
        </button>
        <button type="button" onClick={() => controls.current?.fit()}>
          {t("sheet.fit")}
        </button>
        <button type="button" onClick={() => window.print()}>
          {t("sheet.print")}
        </button>
      </div>
      <div
        className={styles.frame}
        ref={frame}
        data-sheet-window=""
        role="group"
        aria-label={t("sheet.all")}
        aria-describedby={hint}
        tabIndex={0}
      >
        <div
          className={styles.paper}
          ref={drawing}
          style={{ width: rem(layout.width), height: rem(layout.height) }}
        >
          <Lines
            links={layout.links}
            width={layout.width}
            height={layout.height}
            corners={{ across: 0, down: 0 }}
          />
          {layout.cards.map((c) => (
            <PersonCard key={c.key} card={c} words={words} whole isFocus={c.key === layout.focus} />
          ))}
        </div>
      </div>
    </>
  );
}
