import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { readGedcom, writeGedcom } from "../../src/contexts/exchange";

const file = (...rows: string[][]) =>
  [["0", "HEAD"], ["1", "GEDC"], ["2", "VERS", "7.0"], ...rows, ["0", "TRLR"]]
    .map((row) => row.join(" "))
    .join("\r\n");
const person = ["0", "@I1@", "INDI"];
describe("portable family records", () => {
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
