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
