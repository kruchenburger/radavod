import { runInDurableObject } from "cloudflare:test";
import { expect, it } from "vitest";
import { generateFamily } from "../../examples/generate.ts";
import { placesResponse } from "../../src/shared/place-view";
import { fill, rowsOf } from "../storage/schema-1";
import { idOf } from "../storage/tree";
import { Family } from "./family";
import { readTree } from "./read-tree";

const path = "/api/places";

it("serves placed events at the current tree version to signed-in relatives only", async () => {
  const { family, reader, editor, keeper } = await Family.withRoles();
  expect((await family.browser().call("GET", path)).status).toBe(401);
  const example = generateFamily(1, 300);
  await runInDurableObject(family.env.TREE.getByName("family"), (_, state) => {
    fill(state.storage.sql, rowsOf(example));
  });
  const { epoch, version } = await readTree(reader);
  const placed = example.events.filter((event) => event.place !== null);
  expect(placed.length).toBeGreaterThan(0);
  for (const browser of [keeper, reader, editor]) {
    const response = await browser.call("GET", path);
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    const view = placesResponse.parse(await response.json());
    expect(view).toMatchObject({ epoch, version });
    expect(view.places).toHaveLength(example.places.length);
    expect(view.events.map(({ id }) => id).sort()).toEqual(
      placed.map(({ id }) => idOf("event", id)).sort(),
    );
  }
  const cookie = reader.cookie;
  expect((await reader.call("POST", "/api/logout")).status).toBe(204);
  reader.cookie = cookie;
  expect((await reader.call("GET", path)).status).toBe(401);
});

it("records and edits shared places atomically with undo and restoration", async () => {
  const { reader, editor, keeper } = await Family.withRoles();
  const { epoch, version } = await readTree(keeper);
  const first = await keeper.json("POST", "/api/people", {
    body: { epoch, version, action: "first", name: null },
  });
  const person = first.body.person;
  const place = {
    names: [
      { text: "Осочье", language: "ru", from: "", to: "1919" },
      { text: "Осочьевск", language: "ru", from: "1920", to: "" },
    ],
    affiliations: [{ name: "Округ", from: "", to: "1919" }],
    coordinates: { lat: 53.1, lon: 27.1 },
  };
  const write = {
    epoch,
    version: version + 1,
    action: "record",
    person,
    event: { kind: "residence", date: "1890" },
    place,
  };
  const post = (body: object) => editor.call("POST", path, { body });
  const view = async () => placesResponse.parse((await reader.json("GET", path)).body);
  expect((await reader.call("POST", path, { body: write })).status).toBe(403);
  expect((await post({ ...write, epoch: "old" })).status).toBe(409);
  expect(
    (await post({ ...write, place: { ...place, coordinates: { lat: 91, lon: 2 } } })).status,
  ).toBe(400);
  expect((await post({ ...write, person: idOf("person", "absent") })).status).toBe(404);
  expect((await view()).places).toEqual([]);
  expect((await post(write)).status).toBe(201);
  expect((await post(write)).status).toBe(409);
  const made = await view();
  expect(made.version).toBe(version + 2);
  expect(made.events).toMatchObject([{ name: { ru: "Осочье" }, affiliation: "Округ" }]);
  const id = made.places[0]?.id;
  expect(
    (
      await post({
        ...write,
        version: made.version,
        place: id,
        event: { kind: "emigration", date: "1990" },
      })
    ).status,
  ).toBe(201);
  const edit = {
    epoch,
    version: made.version + 1,
    action: "edit",
    id,
    place: { ...place, coordinates: null },
  };
  expect((await post(edit)).status).toBe(201);
  const edited = await view();
  expect(edited.places).toMatchObject([{ coordinates: null }]);
  expect(edited.events.map((event) => event.name.ru)).toEqual(["Осочье", "Осочьевск"]);
  const undo = { epoch, version: edited.version, target: edited.version };
  expect((await editor.call("POST", "/api/history/undo", { body: undo })).status).toBe(204);
  expect((await view()).places).toEqual(made.places);
  const second = await Family.withRoles();
  const copy = await (await keeper.call("POST", "/api/copy")).json();
  expect((await second.keeper.call("POST", "/api/copy/restore", { body: copy })).status).toBe(204);
  const imported = placesResponse.parse((await second.reader.json("GET", path)).body);
  expect(imported.places).toEqual(made.places);
  expect(imported.events).toEqual(edited.events);
  expect(await (await second.keeper.call("POST", "/api/copy")).json()).toEqual(copy);
  const restore = { ...undo, version: edited.version + 1 };
  expect((await keeper.call("POST", "/api/history/restore", { body: restore })).status).toBe(204);
  expect((await view()).places).toEqual(edited.places);
  expect(
    (
      await post({
        ...write,
        version: restore.version + 1,
        event: { id: made.events[0]?.id },
        place: null,
      })
    ).status,
  ).toBe(201);
  expect((await view()).events).toHaveLength(1);
});
