import { parseFuzzyDate } from "../../../kernel/fuzzy-date";
import type { Result } from "../../../kernel/result";
import {
  languageOf,
  scriptOf,
  LONGEST_TEXT,
  MOST_ROWS,
  type PlacedEvent,
  type Table,
  type TablePerson,
} from "./table";

export type GedcomError = { code: "invalid-gedcom" | "too-large" };
type Read = { table: Table; skipped: number };
type Line = { level: number; tag: string; value: string; id: string };
const invalid = { ok: false, error: { code: "invalid-gedcom" } } as const;
const large = { ok: false, error: { code: "too-large" } } as const;

const tags = {
  birth: "BIRT",
  death: "DEAT",
  residence: "RESI",
  emigration: "EMIG",
  burial: "BURI",
  baptism: "BAPM",
} as const;
const kinds = new Map<string, PlacedEvent["kind"]>(
  (Object.keys(tags) as PlacedEvent["kind"][]).map((kind) => [tags[kind], kind]),
);

export function portableKind(kind: string): kind is PlacedEvent["kind"] {
  return Object.hasOwn(tags, kind);
}

function degrees(value: string, latitude: boolean) {
  const match = /^(?<direction>[NSWE])(?<number>\d+(?:\.\d+)?)$/u.exec(value);
  if (!match?.groups) return null;
  const direction = match.groups.direction ?? "";
  const number = Number(match.groups.number);
  if (!(latitude ? "NS" : "EW").includes(direction) || number > (latitude ? 90 : 180)) return null;
  return number && "SW".includes(direction) ? -number : number;
}

/** A conservative subset. Refuse ambiguous parentage instead of turning adoption into blood kinship. */
export function readGedcom(text: string): Result<Read, GedcomError> {
  if (text.length > LONGEST_TEXT) return large;
  const lines: Line[] = [];
  for (const [raw] of text.replace(/^\uFEFF/u, "").matchAll(/[^\r\n]+/gu)) {
    if (!raw.trim()) continue;
    if (lines.length >= 100000) return large;
    const match = /^(\d{1,2}) +(?:(@[^@\s]+@) +)?([A-Z_][A-Z_0-9]*)(?: +(.*))?$/u.exec(raw);
    if (!match) return invalid;
    const [, depth, id = "", tag = "", value = ""] = match;
    const level = Number(depth);
    if (level > (lines.at(-1)?.level ?? -1) + 1 || (level > 0 && id)) return invalid;
    lines.push({ level, id, tag, value: value.trim() });
  }
  const end = lines.at(-1);
  if (lines[0]?.tag !== "HEAD" || end?.tag !== "TRLR" || end.level !== 0) return invalid;
  const table: Table = {
    people: [],
    unions: [],
    links: [],
    left: { notes: 0, statuses: 0 },
    problems: [],
  };
  const ids = new Map<string, TablePerson>();
  const families = new Map<
    string,
    { husband: string; wife: string; children: string[]; married: boolean }
  >();
  const seen = new Set<string>();
  let skipped = 0;
  const references: { person: number; tag: string; ref: string }[] = [];
  let version = "";
  const literal = (text: string) =>
    version === "5.5.1" ? text.replaceAll("@@", "@") : text.replace(/^@@/u, "@");
  let event: PlacedEvent | undefined;
  let subtag = "",
    child = "";
  let lat = "",
    lon = "",
    mapping = false,
    invalidMap = false;
  function finish() {
    if (!one || !event) return;
    const { kind, date, name } = event;
    if (kind === "birth" || kind === "death") {
      if (one[kind] !== null || one.places?.some((e) => e.kind === kind)) {
        skipped++;
        return;
      }
      one[kind] = date;
    } else if (!name) skipped++;
    if (!name) return;
    if (mapping) {
      const north = degrees(lat, true),
        east = degrees(lon, false);
      if (invalidMap || north === null || east === null) skipped++;
      else event.coordinates = { lat: north, lon: east };
    }
    (one.places ??= []).push(event);
  }
  let root = "";
  let parent = "";
  let one: TablePerson | undefined;
  let family: ReturnType<typeof families.get>;
  for (const line of lines) {
    const { level, tag, id, value } = line;
    if (level <= 1) {
      finish();
      const kind = level === 1 && one ? kinds.get(tag) : undefined;
      event = kind ? { kind, date: null, name: "", coordinates: null } : undefined;
      lat = lon = subtag = child = "";
      mapping = invalidMap = false;
    }
    if (level === 0) {
      if (id && seen.has(id)) return invalid;
      if (id) seen.add(id);
      root = tag;
      parent = "";
      one = undefined;
      family = undefined;
      if ((tag === "HEAD" && line !== lines[0]) || (tag === "TRLR" && line !== end)) return invalid;
      if (tag === "INDI") {
        if (!id) return invalid;
        if (ids.size >= MOST_ROWS) return large;
        one = {
          row: ids.size + 1,
          generation: null,
          sex: "unknown",
          living: "unknown",
          names: [],
          birth: null,
          death: null,
          link: null,
          father: null,
          mother: null,
        };
        ids.set(id, one);
        table.people.push(one);
      } else if (tag === "FAM") {
        if (!id) return invalid;
        family = { husband: "", wife: "", children: [], married: false };
        families.set(id, family);
      } else if (tag !== "HEAD" && tag !== "TRLR") skipped++;
      continue;
    }
    if (level === 1) parent = tag;
    if (level === 2) {
      subtag = tag;
      child = "";
    }
    if (level === 3) child = tag;
    if (root === "HEAD") {
      if (level === 2 && parent === "GEDC" && tag === "VERS") version = value;
      continue;
    }
    if (
      (one &&
        level === 2 &&
        parent === "FAMC" &&
        tag === "STAT" &&
        value.toUpperCase() !== "PROVEN") ||
      tag === "ADOP" ||
      (tag === "PEDI" && value.toUpperCase() !== "BIRTH")
    )
      return invalid;
    if (one && level === 1 && (tag === "FAMS" || tag === "FAMC")) {
      references.push({ person: one.row, tag, ref: value });
      continue;
    }
    if (one && level === 1 && tag === "NAME") {
      const [given = "", surname = "", suffix] = literal(value).split("/");
      if (suffix) skipped++;
      one.names.push({
        id: "n" + one.names.length,
        given: given.trim(),
        surname: surname.trim(),
        patronymic: "",
        kind: "variant",
        certainty: "hypothesis",
        language: languageOf(value),
        script: scriptOf(value),
      });
    } else if (one && level === 1 && tag === "SEX") {
      one.sex = value === "M" ? "male" : value === "F" ? "female" : "unknown";
      if (!["M", "F", "U"].includes(value)) skipped++;
    } else if (event) {
      if (level === 1) continue;
      if (
        (level === 2 && tag === "DATE") ||
        (level === 3 && subtag === "DATE" && tag === "PHRASE")
      ) {
        if (event.date !== null) skipped++;
        else if (value) event.date = parseFuzzyDate(literal(value));
      } else if (level === 2 && tag === "PLAC") {
        if (value && !event.name) event.name = literal(value);
        else {
          subtag = "";
          skipped++;
        }
      } else if (level === 3 && subtag === "PLAC" && tag === "MAP" && event.name) {
        if (mapping) invalidMap = true;
        mapping = true;
      } else if (
        level === 4 &&
        child === "MAP" &&
        subtag === "PLAC" &&
        mapping &&
        (tag === "LATI" || tag === "LONG")
      ) {
        if (!value || (tag === "LATI" ? lat : lon)) invalidMap = true;
        if (tag === "LATI") lat = value;
        else lon = value;
      } else skipped++;
    } else if (family && level === 1 && tag === "HUSB" && !family.husband) family.husband = value;
    else if (family && level === 1 && tag === "WIFE" && !family.wife) family.wife = value;
    else if (family && level === 1 && tag === "CHIL") family.children.push(value);
    else if (family && level === 1 && tag === "MARR") family.married = true;
    else if (family && level === 1 && (tag === "HUSB" || tag === "WIFE")) return invalid;
    else if (!(one && level === 1 && ["FAMC", "FAMS", "BIRT", "DEAT"].includes(tag))) skipped++;
  }
  if (!/^(?:5\.5\.1|7\.0(?:\.\d+)?)$/u.test(version) || !ids.size) return invalid;
  // Keep a long family identifier once, even for many children.
  const links = new Map<string, Set<string>>();
  for (const [ref, { husband, wife, children, married }] of families) {
    const members = new Set<string>();
    links.set(ref, members);
    const a = ids.get(husband)?.row ?? null,
      b = ids.get(wife)?.row ?? null;
    if ((husband && a === null) || (wife && b === null) || a === b) return invalid;
    for (const partner of [a, b]) if (partner) members.add(["FAMS", partner].join(" "));
    if (a && b) table.unions.push({ partners: [a, b], kind: married ? "marriage" : "unknown" });
    for (const child of children) {
      const who = ids.get(child);
      if (!who || who.father || who.mother) return invalid;
      members.add(["FAMC", who.row].join(" "));
      who.father = a;
      who.mother = b;
    }
  }
  if (references.some(({ person, tag, ref }) => !links.get(ref)?.has([tag, person].join(" "))))
    return invalid;
  return { ok: true, value: { table, skipped } };
}

const clean = (value: string) =>
  value
    .replaceAll("\0", " ")
    .replace(/[\r\n]/gu, " ")
    .replace(/^@/u, "@@");

/** GEDCOM 7. A family record links back to each partner and child. */
export function writeGedcom(table: Table): string {
  const lines: string[] = [];
  const add = (...parts: (string | number)[]) => lines.push(parts.join(" "));
  add(0, "HEAD");
  add(1, "GEDC");
  add(2, "VERS", "7.0");
  const id = (n: number) => "@I" + n + "@";
  const groups = table.unions.map((u) => ({
    a: u.partners[0] as number | null,
    b: u.partners[1] as number | null,
    married: u.kind === "marriage",
    children: [] as number[],
  }));
  const key = (a: number | null, b: number | null) =>
    [a ?? 0, b ?? 0].sort((x, y) => x - y).join("-");
  const pairs = new Map(groups.map((g) => [key(g.a, g.b), g]));
  for (const who of table.people) {
    const { father: a, mother: b } = who;
    if (!a && !b) continue;
    let group = pairs.get(key(a, b));
    if (!group) {
      group = { a, b, married: false, children: [] };
      groups.push(group);
      pairs.set(key(a, b), group);
    }
    group.children.push(who.row);
  }
  // GEDCOM 7 allows either role. Prefer the conventional order for older readers.
  const sex = new Map(table.people.map((p) => [p.row, p.sex]));
  for (const group of groups) {
    const first = group.a && sex.get(group.a);
    const second = group.b && sex.get(group.b);
    if ((first === "female" && second !== "female") || (second === "male" && first !== "male"))
      [group.a, group.b] = [group.b, group.a];
  }
  const refs = new Map<number, string[]>();
  const link = (row: number, tag: string, ref: string) => {
    const all = refs.get(row) ?? [];
    all.push(tag + " " + ref);
    refs.set(row, all);
  };
  groups.forEach((g, i) => {
    const ref = "@F" + (i + 1) + "@";
    if (g.a) link(g.a, "FAMS", ref);
    if (g.b) link(g.b, "FAMS", ref);
    for (const child of g.children) link(child, "FAMC", ref);
  });
  for (const who of table.people) {
    add(0, id(who.row), "INDI");
    for (const name of who.names) {
      const given = [name.given, name.patronymic].filter(Boolean).join(" ");
      add(1, "NAME", clean(given + " /" + name.surname + "/").trim());
    }
    add(1, "SEX", who.sex === "male" ? "M" : who.sex === "female" ? "F" : "U");
    const events = [...(who.places ?? [])];
    for (const kind of ["birth", "death"] as const) {
      const date = who[kind];
      if (date && !events.some((e) => e.kind === kind))
        events.push({ kind, date, name: "", coordinates: null });
    }
    for (const { kind, date, name, coordinates } of events) {
      add(1, tags[kind]);
      if (date) {
        if (/^\d{1,4}$/u.test(date.text)) add(2, "DATE", date.text);
        else {
          add(2, "DATE");
          add(3, "PHRASE", clean(date.text));
        }
      }
      if (!name) continue;
      add(2, "PLAC", clean(name));
      if (coordinates) {
        const { lat, lon } = coordinates;
        const decimal = (n: number) =>
          Math.abs(n)
            .toFixed(12)
            .replace(/\.?0+$/u, "");
        add(3, "MAP");
        add(4, "LATI", (lat < 0 ? "S" : "N") + decimal(lat));
        add(4, "LONG", (lon < 0 ? "W" : "E") + decimal(lon));
      }
    }
    for (const ref of refs.get(who.row) ?? []) add(1, ref);
  }
  groups.forEach((g, i) => {
    add(0, "@F" + (i + 1) + "@", "FAM");
    if (g.a) add(1, "HUSB", id(g.a));
    if (g.b) add(1, "WIFE", id(g.b));
    for (const child of g.children) add(1, "CHIL", id(child));
    if (g.married) add(1, "MARR", "Y");
  });
  add(0, "TRLR");
  return lines.join("\r\n") + "\r\n";
}
