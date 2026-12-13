import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { readGedcom, writeGedcom } from "../../src/contexts/exchange";

const file = (...rows: string[][]) =>
  [["0", "HEAD"], ["1", "GEDC"], ["2", "VERS", "7.0"], ...rows, ["0", "TRLR"]]
    .map((row) => row.join(" "))
    .join("\r\n");
const person = ["0", "@I1@", "INDI"];
describe("portable family records", () => {
  it.each(["5.5.1", "7.0"])("keeps places with their own event in %s", (version) => {
    const text = file(
      person,
      ["1", "BIRT"],
      ["2", "PLAC", "Near the woods"],
      ["1", "BIRT"],
      ["2", "DATE", "1880"],
      ["2", "PLAC", "Other version"],
      ["1", "RESI"],
      ["2", "PLAC", "Alderwyck, Canada"],
      ["3", "MAP"],
      ["4", "LONG", "W65.94"],
      ["4", "LATI", "N45.32"],
      ["2", "DATE", "1910"],
      ["1", "EMIG"],
      ["2", "PLAC", "Port"],
      ["3", "MAP"],
      ["4", "LATI", "S0.5"],
      ["4", "LONG", "E0"],
    ).replace("7.0", version);
    const read = readGedcom(text);
    if (!read.ok) throw new Error(read.error.code);
    expect(read.value.table.people[0]).toMatchObject({
      birth: null,
      places: [
        { kind: "birth", name: "Near the woods", date: null, coordinates: null },
        {
          kind: "residence",
          name: "Alderwyck, Canada",
          date: { text: "1910" },
          coordinates: { lat: 45.32, lon: -65.94 },
        },
        { kind: "emigration", name: "Port", coordinates: { lat: -0.5, lon: 0 } },
      ],
    });
    expect(read.value.skipped).toBeGreaterThan(0);
    const back = readGedcom(writeGedcom(read.value.table));
    expect(back.ok && back.value.table).toEqual(read.value.table);
  });
  it.each(["N91", "45", "S4x", "N1e2", "N45.2.1"])(
    "drops a bad map pair (%s) and keeps the name",
    (lat) => {
      const read = readGedcom(
        file(
          person,
          ["1", "DEAT"],
          ["2", "PLAC", "Mill"],
          ["3", "MAP"],
          ["4", "LATI", lat],
          ["4", "LONG", "E26"],
        ),
      );
      expect(read.ok && read.value.table.people[0]?.places).toMatchObject([
        { name: "Mill", coordinates: null },
      ]);
      expect(read.ok && read.value.skipped).toBeGreaterThan(0);
    },
  );
  it("ties a child to both parents and leaves contact details behind", () => {
    const input = file(
      person,
      ["1", "NAME", "Fern /Elm/"],
      ["1", "EMAIL", "not-for-import"],
      ["1", "BIRT"],
      ["2", "DATE", "1901"],
      ["1", "DEAT"],
      ["2", "DATE", "about 1990"],
      ["0", "@I2@", "INDI"],
      ["0", "@I3@", "INDI"],
      ["0", "@F1@", "FAM"],
      ["1", "CHIL", "@I1@"],
      ["1", "HUSB", "@I2@"],
      ["1", "WIFE", "@I3@"],
    );
    const result = readGedcom(input);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.table.people[0]).toMatchObject({
      father: 2,
      mother: 3,
      birth: { text: "1901" },
      names: [{ given: "Fern", surname: "Elm" }],
    });
    expect(result.value.skipped).toBe(1);
    expect(JSON.stringify(result)).not.toContain("not-for-import");
    const again = readGedcom(writeGedcom(result.value.table));
    expect(again.ok && again.value.table).toEqual(result.value.table);
  });
  it("escapes only a leading at sign in version seven", () => {
    const input = file(person, ["1", "NAME", "@@Fern@@ /Elm@/"]);
    const parsed = readGedcom(input);
    expect(parsed.ok && parsed.value.table.people[0]?.names[0]?.given).toBe("@Fern@@");
    if (parsed.ok) expect(writeGedcom(parsed.value.table)).toContain("@@Fern@@ /Elm@/");
    const older = readGedcom(input.replace("7.0", "5.5.1"));
    expect(older.ok && older.value.table.people[0]?.names[0]?.given).toBe("@Fern@");
  });
  it("keeps a known mother in the wife slot for older readers", () => {
    const parsed = readGedcom(
      file(
        person,
        ["1", "SEX", "F"],
        ["0", "@I2@", "INDI"],
        ["0", "@F1@", "FAM"],
        ["1", "HUSB", "@I1@"],
        ["1", "CHIL", "@I2@"],
      ),
    );
    expect(parsed.ok).toBe(true);
    if (parsed.ok)
      expect(writeGedcom(parsed.value.table)).toContain(["1", "WIFE", "@I1@"].join(" "));
  });
  it("refuses ambiguous references and truncated files", () => {
    for (const input of [
      file(person, person),
      file(
        person,
        ["1", "FAMC", "@F1@"],
        ["2", "STAT", "DISPROVEN"],
        ["0", "@I2@", "INDI"],
        ["0", "@F1@", "FAM"],
        ["1", "HUSB", "@I2@"],
        ["1", "CHIL", "@I1@"],
      ),
      file(person, ["1", "FAMC", "@F2@"]),
      file(person, ["0", "@F1@", "FAM"], ["1", "CHIL", "@I9@"]),
      file(person).slice(0, -4),
      file(person, ["1", "FAMC", "@F1@"], ["2", "PEDI", "ADOPTED"]),
    ])
      expect(readGedcom(input).ok).toBe(false);
  });
  it("never gives the first place the coordinates of a second one", () => {
    const parsed = readGedcom(
      file(
        person,
        ["1", "RESI"],
        ["2", "PLAC", "@@Elm"],
        ["2", "PLAC", "Oak"],
        ["3", "MAP"],
        ["4", "LATI", "N2"],
        ["4", "LONG", "E3"],
      ),
    );
    expect(parsed.ok && parsed.value.table.people[0]?.places?.[0]).toMatchObject({
      name: "@Elm",
      coordinates: null,
    });
    if (parsed.ok) expect(writeGedcom(parsed.value.table)).toContain("@@Elm");
  });
  it("keeps a single name on one record", () => {
    fc.assert(
      fc.property(fc.stringMatching(/^[a-zA-Z]{1,30}$/u), (given) => {
        const result = readGedcom(file(person, ["1", "NAME", given]));
        expect(result.ok && result.value.table.people[0]?.names[0]?.given).toBe(given);
      }),
      { numRuns: 40 },
    );
  });
});

it("accepts long family identifiers with reciprocal links and blank lines", () => {
  const ref = "@" + "F".repeat(4096) + "@";
  const text = file(person, ["1", "FAMS", ref], ["0", ref, "FAM"], ["1", "HUSB", "@I1@"]);
  expect(readGedcom("\n".repeat(5000) + text).ok).toBe(true);
});
