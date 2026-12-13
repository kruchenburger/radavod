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
});
