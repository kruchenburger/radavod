import type { Hono } from "hono";
import { copyLimit } from "../../shared/copy";
import { jsonOf } from "../../shared/rows";
import { type ImportTableInput, importTableInput, type TableImported } from "../../shared/exchange";
import { allow, type Api, type ApiContext, badRequest, refused } from "../auth";
import { FAMILY_ID, stubFor } from "../stub";

/**
 * A request is read no further than this: a table of the most rows and characters the import takes
 * is far smaller, even in the bytes of UTF-8 and quoted in JSON.
 */
const MOST_BYTES = 8_000_000;

/** Import into the tree. A keeper does it: the rights call it exchange. */
export function exchangeRoutes(app: Hono<Api>): void {
  app.post("/api/copy", allow("exchange"), async (c) => {
    const copy = await treeOf(c).copy();
    if (!copy) return refused(c, { code: "empty-copy" });
    const bytes = new TextEncoder().encode(copy);
    if (bytes.length > copyLimit) return refused(c, { code: "too-large" });
    return new Response(bytes, {
      headers: {
        "cache-control": "private, no-store",
        "content-type": "application/json",
        "content-disposition": "attachment; filename=radavod.json",
      },
    });
  });
  app.post("/api/copy/restore", allow("exchange"), async (c) => {
    const body = await textOf(c, copyLimit);
    if (body === null) return refused(c, { code: "too-large" });
    const code = await treeOf(c).loadCopy(body);
    return code ? refused(c, { code }) : c.body(null, 204);
  });

  app.post("/api/export/gedcom", allow("exchange"), async (c) => {
    const text = await treeOf(c).gedcom();
    if (text === null) return refused(c, { code: "empty-gedcom" });
    return new Response(text, {
      headers: {
        "cache-control": "private, no-store",
        "content-type": "text/vnd.familysearch.gedcom; charset=utf-8",
        "content-disposition": "attachment; filename=family.ged",
      },
    });
  });
  for (const preview of [true, false]) {
    app.post(
      preview ? "/api/import/gedcom/preview" : "/api/import/gedcom",
      allow("exchange"),
      async (c) => {
        const input = await tableOf(c);
        if (input === "too-large") return refused(c, { code: input });
        if (!input) return badRequest(c);
        const done = await treeOf(c).loadGedcom(
          input.text,
          c.get("signed").member,
          Date.now(),
          preview,
        );
        if (!done.ok) return refused(c, done.error);
        return preview ? c.json(done.value) : c.json({ people: done.value.people.length }, 201);
      },
    );
  }
  // What a table would add, with every problem of it. Nothing is written.
  app.post("/api/import/table/preview", allow("exchange"), async (c) => {
    const input = await tableOf(c);
    if (input === "too-large") return refused(c, { code: input });
    if (input === null) return badRequest(c);
    const preview = await treeOf(c).previewTable(input.text);
    return preview.ok ? c.json(preview.value) : refused(c, preview.error);
  });

  app.post("/api/import/table", allow("exchange"), async (c) => {
    const input = await tableOf(c);
    if (input === "too-large") return refused(c, { code: input });
    if (input === null) return badRequest(c);
    const done = await treeOf(c).importTable(input.text, c.get("signed").member, Date.now());
    if (!done.ok) return refused(c, done.error);
    const answer: TableImported = { people: done.value.people.length };
    return c.json(answer, 201);
  });
}

/** The body by its schema, read in parts and given up at the limit, whatever its length says. */
async function tableOf(c: ApiContext): Promise<ImportTableInput | "too-large" | null> {
  const text = await textOf(c, MOST_BYTES);
  if (text === null) return "too-large";
  const parsed = importTableInput.safeParse(jsonOf(text));
  return parsed.success ? parsed.data : null;
}
async function textOf(c: ApiContext, limit: number): Promise<string | null> {
  if (Number(c.req.header("content-length") ?? 0) > limit) return null;
  const reader = c.req.raw.body?.getReader();
  if (reader === undefined) return "";
  const parts: Uint8Array[] = [];
  let size = 0;
  for (let part = await reader.read(); !part.done; part = await reader.read()) {
    size += part.value.byteLength;
    if (size > limit) {
      await reader.cancel();
      return null;
    }
    parts.push(part.value);
  }
  const bytes = new Uint8Array(size);
  let at = 0;
  for (const part of parts) {
    bytes.set(part, at);
    at += part.byteLength;
  }
  return new TextDecoder().decode(bytes);
}

function treeOf(c: ApiContext) {
  return stubFor(c.env.TREE, FAMILY_ID, c.env);
}
