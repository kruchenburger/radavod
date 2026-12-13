import { expect, it } from "vitest";
import { parseCopy, type TreeCopy } from "../../src/shared/copy";
import table from "../exchange/family-table.csv?raw";
import { readTree } from "./read-tree";
import { Family } from "./family";

it("moves history between fresh installations without transferring membership or partially applying a broken copy", async () => {
  const { keeper, editor } = await Family.withRoles();
  const second = await Family.withRoles();
  const path = "/api/copy";
  expect((await editor.call("POST", path)).status).toBe(403);
  expect((await keeper.call("POST", "/api/import/table", { body: { text: table } })).status).toBe(
    201,
  );
  const member = (await keeper.json("GET", "/api/session")).body.member;
  const head = await keeper.json("GET", "/api/history");
  const input = { version: 1, epoch: head.body.epoch, target: 1 };
  expect((await editor.call("POST", "/api/history/undo", { body: input })).status).toBe(204);
  expect(
    (await keeper.call("POST", "/api/history/restore", { body: { ...input, version: 2 } })).status,
  ).toBe(204);
  const response = await keeper.call("POST", path);
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toContain("no-store");
  const copy = await response.json<TreeCopy>();
  expect(JSON.stringify(copy)).not.toContain(member);
  expect(copy.entries).toHaveLength(3);
  const restore = path + "/restore";
  expect((await second.editor.call("POST", restore, { body: copy })).status).toBe(403);
  const duplicate = structuredClone(copy);
  const changes = duplicate.entries[0]!.changes;
  changes.push(changes[0]!);
  expect((await second.keeper.call("POST", restore, { body: duplicate })).status).toBe(400);
  const broken = {
    ...copy,
    entries: [
      ...copy.entries,
      { ...copy.entries[0], changes: [{ aggregate: "person/bad", value: {} }] },
    ],
  };
  expect((await second.keeper.call("POST", restore, { body: broken })).status).toBe(400);
  expect((await second.keeper.call("POST", restore, { body: copy })).status).toBe(204);
  expect((await second.keeper.call("POST", restore, { body: copy })).status).toBe(409);
  const again = await second.keeper.json("POST", path);
  expect(again.body).toEqual(copy);
});

it("carries a cited date and a trashed person through restoration", async () => {
  const { keeper } = await Family.withRoles();
  const second = await Family.withRoles();
  await keeper.call("POST", "/api/import/table", { body: { text: table } });
  const { epoch, people } = await readTree(keeper);
  const person = people[0]!.id;
  expect(
    (
      await keeper.call("POST", "/api/records", {
        body: { person, epoch, version: 1, kind: "birth", date: "1891", source: "Family notebook" },
      })
    ).status,
  ).toBe(201);
  expect(
    (await keeper.call("POST", "/api/trash/move", { body: { person, epoch, version: 2 } })).status,
  ).toBe(204);
  const copy = await (await keeper.call("POST", "/api/copy")).json();
  expect(JSON.stringify(copy)).not.toContain(
    (await keeper.json("GET", "/api/session")).body.member,
  );
  expect((await second.keeper.call("POST", "/api/copy/restore", { body: copy })).status).toBe(204);
  expect(await (await second.keeper.call("POST", "/api/copy")).json()).toEqual(copy);
  const head = await readTree(second.keeper);
  expect(
    (
      await second.keeper.call("POST", "/api/trash/restore", {
        body: { person, epoch: head.epoch, version: 3 },
      })
    ).status,
  ).toBe(204);
  const records = await second.keeper.call("GET", "/api/records/" + person);
  expect(await records.json()).toContainEqual(
    expect.objectContaining({ date: "1891", sources: ["Family notebook"] }),
  );
});

it("rejects deeply nested values before recursive validation", async () => {
  const { keeper } = await Family.withRoles();
  let value: unknown = null;
  for (let i = 0; i < 80; i++) value = [value];
  const body = {
    format: `radavod-backup`,
    version: 1,
    entries: [
      {
        at: 0,
        author: 1,
        scenario: "test",
        title: null,
        changes: [{ aggregate: "person/p1", value }],
      },
    ],
  };
  expect(parseCopy(JSON.stringify(body))).toBeNull();
  expect(
    parseCopy(
      JSON.stringify({
        ...body,
        entries: [{ ...body.entries[0], changes: [], title: '["'.repeat(100) }],
      }),
    ),
  ).not.toBeNull();
  expect(await keeper.json("POST", "/api/copy/restore", { body })).toEqual({
    status: 400,
    body: { error: "invalid-copy" },
  });
});
