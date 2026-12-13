import type { Hono } from "hono";
import { trashInput } from "../../shared/trash";
import { historyInput } from "../../shared/history";
import { type Api, allow, bodyOf, badRequest, refused } from "../auth";
import { FAMILY_ID, stubFor } from "../stub";

export function historyRoutes(app: Hono<Api>): void {
  app.get("/api/trash", allow("undo-and-trash"), async (c) =>
    c.json(await stubFor(c.env.TREE, FAMILY_ID, c.env).trashPage(), 200, {
      "cache-control": "private, no-store",
    }),
  );
  for (const action of ["move", "preview", "restore", "erase"] as const) {
    app.post(
      "/api/trash/" + action,
      allow(action === "erase" ? "erase" : "undo-and-trash"),
      async (c) => {
        const input = await bodyOf(c, trashInput);
        if (!input) return badRequest(c);
        const result = await stubFor(c.env.TREE, FAMILY_ID, c.env).changeTrash(
          action,
          input,
          c.get("signed").member,
          Date.now(),
        );
        if (!result.ok) return refused(c, result.error);
        return result.value === null
          ? c.body(null, 204)
          : c.json(result.value, 200, { "cache-control": "private, no-store" });
      },
    );
  }
  app.get("/api/history", allow("read-journal"), async (c) => {
    const raw = c.req.query("before");
    if (raw !== undefined && !/^[1-9][0-9]{0,14}$/u.test(raw)) return badRequest(c);
    const page = await stubFor(c.env.TREE, FAMILY_ID, c.env).historyPage(
      raw === undefined ? undefined : Number(raw),
    );
    return c.json(page, 200, { "cache-control": "private, no-store" });
  });
  app.post("/api/history/preview", allow("read-journal"), async (c) => {
    const input = await bodyOf(c, historyInput);
    if (!input) return badRequest(c);
    const snapshot = await stubFor(c.env.TREE, FAMILY_ID, c.env).previewVersion(input);
    if (snapshot === null) return refused(c, { code: "stale-version" });
    return c.json(snapshot, 200, { "cache-control": "private, no-store" });
  });
  for (const action of ["undo", "restore"] as const) {
    app.post(
      "/api/history/" + action,
      allow(action === "undo" ? "undo-and-trash" : "exchange"),
      async (c) => {
        const input = await bodyOf(c, historyInput);
        if (!input || (action === "undo" && !input.target)) return badRequest(c);
        const result = await stubFor(c.env.TREE, FAMILY_ID, c.env).changeHistory(
          action,
          input,
          c.get("signed").member,
          Date.now(),
        );
        return result.ok ? c.body(null, 204) : refused(c, result.error);
      },
    );
  }
}
