import type { Hono } from "hono";
import { allow, type Api } from "../auth";
import { FAMILY_ID, stubFor } from "../stub";

export function treeRoutes(app: Hono<Api>): void {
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
