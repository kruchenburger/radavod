import { expect, it } from "vitest";
import { treeSnapshotSchema } from "../../src/shared/tree";
import { Family } from "./family";

const path = "/api/people";

it("keeps edits atomic, attributed to the session and guarded by the version seen", async () => {
  const { family, reader, editor, keeper } = await Family.withRoles();
  const tree = family.env.TREE.getByName("family");
  const { epoch, version } = await tree.snapshot();
  const first = {
    epoch,
    version,
    action: "first",
    name: { language: "en", script: "Latn", given: "Fern", surname: "Elm", patronymic: "" },
  };
  expect((await reader.call("POST", path, { body: first })).status).toBe(403);
  expect((await editor.call("POST", path, { body: { ...first, actor: "fake" } })).status).toBe(400);
  const added = await editor.json("POST", path, { body: first });
  expect(added.status).toBe(201);
  const person = added.body.person;
  expect(person).toMatch(/^person_/u);
  expect((await keeper.call("POST", path, { body: first })).status).toBe(409);
  expect(
    (await keeper.call("POST", path, { body: { ...first, version: version + 1 } })).status,
  ).toBe(409);
  const child = { action: "child", of: person, epoch, version: version + 1, name: null };
  expect((await editor.call("POST", path, { body: { ...child, epoch: "old" } })).status).toBe(409);
  expect((await editor.call("POST", path, { body: child })).status).toBe(201);
  const rename = {
    ...first,
    action: "name",
    of: person,
    version: version + 2,
    name: { ...first.name, given: "Leaf" },
  };
  expect((await keeper.call("POST", path, { body: rename })).status).toBe(201);
  for (const [offset, action] of ["parent", "parent", "partner"].entries()) {
    const body = { ...child, action, version: version + 3 + offset };
    expect((await editor.call("POST", path, { body })).status).toBe(201);
  }
  const third = { ...child, action: "parent", version: version + 6 };
  expect(await editor.json("POST", path, { body: third })).toEqual({
    status: 400,
    body: { error: "third-main-blood-parent" },
  });
  const packed = await tree.snapshot();
  const stream = new Response(packed.body).body?.pipeThrough(new DecompressionStream("gzip"));
  const snapshot = treeSnapshotSchema.parse(await new Response(stream).json());
  expect(snapshot.version).toBe(version + 6);
  expect(snapshot.people).toHaveLength(5);
  expect(snapshot.people.find((one) => one.id === person)).toMatchObject({
    name: { given: "Leaf", language: "en", script: "Latn", certainty: "unresolved" },
    otherNames: [{ given: "Fern" }],
  });
  expect(
    snapshot.people.find((one) => one.parents.some((link) => link.parent === person)),
  ).toMatchObject({
    name: null,
    parents: [{ parent: person }],
  });
});
