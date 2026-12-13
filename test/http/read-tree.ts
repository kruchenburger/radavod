import { expect } from "vitest";
import type { Browser } from "./family";
import { treeSnapshotSchema } from "../../src/shared/tree";
export async function readTree(browser: Browser) {
  const response = await browser.call("GET", "/api/tree");
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toContain("no-store");
  expect(response.headers.get("content-type")).toContain("application/json");
  expect(response.headers.get("content-encoding")).toBe("gzip");
  if (!response.body) throw new Error("empty-response");
  const stream = response.body.pipeThrough(new DecompressionStream("gzip"));
  return treeSnapshotSchema.parse(await new Response(stream).json());
}
