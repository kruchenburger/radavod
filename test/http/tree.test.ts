import { expect, it } from "vitest";
import { treeSnapshotSchema } from "../../src/shared/tree";
import table from "../exchange/family-table.csv?raw";
import { type Browser, Family } from "./family";

async function readTree(browser: Browser) {
  const response = await browser.call("GET", "/api/tree");
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toContain("no-store");
  expect(response.headers.get("content-type")).toContain("application/json");
  expect(response.headers.get("content-encoding")).toBe("gzip");
  if (!response.body) throw new Error("empty-response");
  const stream = response.body.pipeThrough(new DecompressionStream("gzip"));
  return treeSnapshotSchema.parse(await new Response(stream).json());
}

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
