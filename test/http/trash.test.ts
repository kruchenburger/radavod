import { expect, it } from "vitest";
import table from "../exchange/family-table.csv?raw";
import { Family } from "./family";
it("limits erasure to the keeper and a current trash entry, with preview and restore", async () => {
  const { reader, editor, keeper } = await Family.withRoles();
  const path = "/api/trash";
  expect((await reader.call("GET", path)).status).toBe(403);
  await keeper.call("POST", "/api/import/table", { body: { text: table } });
  const { epoch } = await (await editor.call("GET", path)).json<{ epoch: string }>();
  const snapshot = await editor.call("POST", "/api/history/preview", {
    body: { epoch, version: 1, target: 1 },
  });
  const person = (await snapshot.json<{ people: { id: string }[] }>()).people[0]!.id;
  const act = async (who: typeof editor, action: string, version: number) =>
    who.call("POST", path + "/" + action, { body: { epoch, version, person } });
  expect((await act(reader, "move", 1)).status).toBe(403);
  expect((await act(keeper, "erase", 1)).status).toBe(404);
  expect((await act(editor, "move", 1)).status).toBe(204);
  expect(await (await editor.call("GET", path)).json()).toMatchObject({
    version: 2,
    people: [{ id: person }],
  });
  expect((await act(editor, "restore", 1)).status).toBe(409);
  expect((await act(editor, "preview", 2)).status).toBe(200);
  expect((await act(editor, "restore", 2)).status).toBe(204);
  expect((await act(editor, "move", 3)).status).toBe(204);
  expect((await act(editor, "erase", 4)).status).toBe(403);
  expect((await act(keeper, "erase", 4)).status).toBe(200);
  expect(await (await editor.call("GET", path)).json()).toMatchObject({ people: [] });
  expect((await act(editor, "restore", 4)).status).toBe(409);
});
