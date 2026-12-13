import { expect, it } from "vitest";
import type { TreeCopy } from "../../src/shared/copy";
import table from "../exchange/family-table.csv?raw";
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
