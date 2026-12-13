import { expect, it } from "vitest";
import { Family } from "./family";
import { readTree } from "./read-tree";

it("keeps earlier dates and their sources when a new main date is recorded", async () => {
  const { keeper, editor, reader } = await Family.withRoles();
  const head = await readTree(keeper);
  const { version, epoch } = head;
  const first = await keeper.json("POST", "/api/people", {
    body: { version, epoch, action: "first", name: null },
  });
  const person = first.body.person;
  const path = "/api/records";
  const body = {
    person,
    version: version + 1,
    epoch,
    kind: "birth",
    date: "about 1890",
    source: "Family notebook",
  };
  expect((await reader.call("POST", path, { body })).status).toBe(403);
  expect((await editor.call("POST", path, { body })).status).toBe(201);
  expect((await editor.call("POST", path, { body })).status).toBe(409);
  expect(
    (
      await editor.call("POST", path, {
        body: { ...body, version: version + 2, date: "1891", source: "" },
      })
    ).status,
  ).toBe(201);
  const read = await reader.call("GET", path + "/" + String(person));
  expect(read.headers.get("cache-control")).toContain("no-store");
  expect(await read.json()).toEqual([
    {
      kind: "birth",
      date: "about 1890",
      main: false,
      certainty: "one-source",
      sources: ["Family notebook"],
    },
    { kind: "birth", date: "1891", main: true, certainty: "hypothesis", sources: [] },
  ]);
  const now = await readTree(reader);
  expect(now.version).toBe(version + 3);
  expect(now.people[0]?.birth?.text).toBe("1891");
  const archive = {
    repository: "Invented holdings",
    page: "12/3/45",
    accessed: "2025-03-01",
    note: "Margin",
  };
  const find = { ...body, version: now.version, source: "Invented register", archive };
  for (const invalid of [
    { ...find, source: " " },
    { ...find, archive: { ...archive, accessed: "2025-02-29" } },
    { ...find, archive: { ...archive, page: " " } },
  ]) {
    expect((await editor.call("POST", path, { body: invalid })).status).toBe(400);
  }
  expect((await reader.call("POST", path, { body: find })).status).toBe(403);
  expect((await editor.call("POST", path, { body: find })).status).toBe(201);
  const updated = await reader.call("GET", path + "/" + String(person));
  expect(await updated.json()).toContainEqual(
    expect.objectContaining({ main: true, sources: [{ title: find.source, ...archive }] }),
  );
});
