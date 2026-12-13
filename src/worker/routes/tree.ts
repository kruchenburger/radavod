import type { Hono } from "hono";
import { placeInput } from "../../shared/place-input";
import { recordInput } from "../../shared/records";
import { personIdSchema } from "../../shared/values";
import { writePersonInput } from "../../shared/people";
import { allow, type Api, badRequest, bodyOf, refused } from "../auth";
import { FAMILY_ID, stubFor } from "../stub";

export function treeRoutes(app: Hono<Api>): void {
  app.post("/api/people", allow("edit-tree"), async (c) => {
    const input = await bodyOf(c, writePersonInput);
    if (!input) return badRequest(c);
    const result = await stubFor(c.env.TREE, FAMILY_ID, c.env).changePerson(
      input,
      c.get("signed").member,
      Date.now(),
    );
    return result.ok ? c.json(result.value, 201) : refused(c, result.error);
  });

  app.get("/api/records/:person", allow("read-tree"), async (c) => {
    const id = personIdSchema.safeParse(c.req.param("person"));
    if (!id.success) return badRequest(c);
    const rows = await stubFor(c.env.TREE, FAMILY_ID, c.env).records(id.data);
    return c.json(rows, 200, { "cache-control": "private, no-store" });
  });
  app.post("/api/records", allow("edit-tree"), async (c) => {
    const input = await bodyOf(c, recordInput);
    if (!input) return badRequest(c);
    const result = await stubFor(c.env.TREE, FAMILY_ID, c.env).record(
      input,
      c.get("signed").member,
      Date.now(),
    );
    return result.ok ? c.json({}, 201) : refused(c, result.error);
  });

  app.get("/api/places", allow("read-tree"), async (c) => {
    const view = await stubFor(c.env.TREE, FAMILY_ID, c.env).places();
    return c.json(view, 200, { "cache-control": "private, no-store" });
  });

  app.post("/api/places", allow("edit-tree"), async (c) => {
    const input = await bodyOf(c, placeInput);
    if (!input) return badRequest(c);
    const result = await stubFor(c.env.TREE, FAMILY_ID, c.env).changePlace(
      input,
      c.get("signed").member,
      Date.now(),
    );
    return result.ok ? c.json({}, 201) : refused(c, result.error);
  });

  app.get("/api/tree", allow("read-tree"), async (c) => {
    const tree = stubFor(c.env.TREE, FAMILY_ID, c.env);
    const { body, encoding } = await tree.snapshot();
    return new Response(body, {
      // The tree keeps the snapshot compressed. Do not compress it a second time.
      encodeBody: "manual",
      headers: {
        "content-type": "application/json",
        "content-encoding": encoding,
        "cache-control": "private, no-store",
      },
    });
  });
}
