import { expect, it } from "vitest";
import { readTree } from "./read-tree";
import table from "../exchange/family-table.csv?raw";
import { Family } from "./family";

it("gives every signed-in role the current tree and refuses a revoked session", async () => {
  const { family, reader, editor, keeper } = await Family.withRoles();
  expect((await family.browser().call("GET", "/api/tree")).status).toBe(401);
  const empty = await readTree(reader);
  expect(empty.people).toHaveLength(0);
  const done = await keeper.call("POST", "/api/import/table", { body: { text: table } });
  expect(done.status).toBe(201);
  const tree = await readTree(keeper);
  expect(tree.version).toBe(empty.version + 1);
  expect(tree.people).toHaveLength(44);
  expect(await readTree(editor)).toEqual(tree);
  expect(await readTree(reader)).toEqual(tree);

  const cookie = reader.cookie;
  expect((await reader.call("POST", "/api/logout")).status).toBe(204);
  reader.cookie = cookie;
  expect((await reader.call("GET", "/api/tree")).status).toBe(401);
});
