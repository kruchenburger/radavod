import { expect, it } from "vitest";
import { Family } from "./family";
import { readGedcom } from "../../src/contexts/exchange";

it("previews a portable family, applies once and gives the keeper a readable file", async () => {
  const { keeper, editor } = await Family.withRoles();
  expect((await keeper.json("POST", "/api/export/gedcom")).body).toEqual({ error: "empty-gedcom" });
  const text = [
    ["0", "HEAD"],
    ["1", "GEDC"],
    ["2", "VERS", "5.5.1"],
    ["0", "@I1@", "INDI"],
    ["1", "NAME", "Fern /Elm/"],
    ["1", "BIRT"],
    ["2", "DATE", "1901"],
    ["1", "PHON", "123"],
    ["0", "TRLR"],
  ]
    .map((row) => row.join(" "))
    .join("\n");
  const path = "/api/import/gedcom";
  const init = { body: { text } };
  expect((await editor.call("POST", path, init)).status).toBe(403);
  expect((await editor.call("POST", "/api/export/gedcom")).status).toBe(403);
  expect((await keeper.json("POST", path + "/preview", init)).body).toMatchObject({
    people: [{ given: "Fern", born: "1901" }],
    skipped: 1,
  });
  expect((await keeper.call("POST", path, init)).status).toBe(201);
  expect((await keeper.call("POST", path, init)).status).toBe(409);
  const response = await keeper.call("POST", "/api/export/gedcom");
  expect(response.headers.get("cache-control")).toContain("no-store");
  const file = await response.text();
  expect(file).not.toContain("123");
  const parsed = readGedcom(file);
  expect(parsed.ok && parsed.value.table.people).toMatchObject([
    { names: [{ given: "Fern" }], birth: { text: "1901" } },
  ]);
});
