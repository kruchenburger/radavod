import { expect, it } from "vitest";
import { treeSnapshotSchema } from "../../src/shared/tree";
import table from "../exchange/family-table.csv?raw";
import { Family } from "./family";

it("previews, undoes and restores without exposing patches or overwriting newer edits", async () => {
  const { reader, editor, keeper } = await Family.withRoles();
  const path = "/api/history";
  expect((await reader.call("GET", path)).status).toBe(403);
  expect((await keeper.call("POST", "/api/import/table", { body: { text: table } })).status).toBe(
    201,
  );
  const response = await editor.call("GET", path);
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toContain("no-store");
  const list = await response.json<{ epoch: string; version: number; entries: unknown[] }>();
  expect(list.version).toBe(1);
  expect(list.entries).toEqual([
    { number: 1, at: expect.any(Number), scenario: "import-table", title: null },
  ]);
  const body = { epoch: list.epoch, version: 1, target: 1 };
  expect((await reader.call("POST", path + "/preview", { body })).status).toBe(403);
  expect(
    (await editor.call("POST", path + "/preview", { body: { ...body, target: 2 } })).status,
  ).toBe(400);
  const preview = await editor.json("POST", path + "/preview", { body });
  expect(treeSnapshotSchema.parse(preview.body).people).toHaveLength(44);
  expect((await reader.call("POST", path + "/undo", { body })).status).toBe(403);
  expect((await editor.call("POST", path + "/undo", { body })).status).toBe(204);
  expect((await keeper.call("POST", path + "/restore", { body })).status).toBe(409);
  const current = { ...body, version: 2 };
  expect((await editor.call("POST", path + "/restore", { body: current })).status).toBe(403);
  expect(
    (await keeper.call("POST", path + "/restore", { body: { ...current, epoch: "old" } })).status,
  ).toBe(409);
  expect((await keeper.call("POST", path + "/restore", { body: current })).status).toBe(204);
  const after = await editor.call("GET", path + "?before=3");
  expect(await after.json()).toMatchObject({ version: 3, entries: [{ number: 2 }, { number: 1 }] });
});
