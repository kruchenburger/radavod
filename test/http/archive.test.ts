import { runInDurableObject } from "cloudflare:test";
import { sqliteAccess } from "../../src/contexts/access";
import { afterEach, expect, it, vi } from "vitest";
import { client } from "./mcp-client";

afterEach(() => vi.unstubAllGlobals());

const fixture = [
  "Жужжев",
  ["Жужжев <b>Тест</b> (1890)", "bad"],
  ["<i>Минск</i>", ""],
  ["https://ru.openlist.wiki/Test", "https://example.org/"],
];
it("sends only explicit archive searches, logs each miss and leaves the tree connected", async () => {
  const fetcher = vi.fn(async (_url: URL, _options: RequestInit) => Response.json(fixture));
  vi.stubGlobal("fetch", fetcher);
  const { rpc, keeper, browser } = await client();
  const path = "/api/research/sharing";
  const settings = (archives: boolean) => ({
    body: { enabled: true, includeLiving: false, archives },
  });
  const search = (query = "Жужжев") =>
    rpc("tools/call", { name: "search_archives", arguments: { sources: ["openList"], query } });
  expect(JSON.stringify(await rpc("tools/list"))).not.toContain("search_archives");
  expect((await browser.call("POST", path, settings(true))).status).toBe(403);
  expect((await keeper.call("POST", path, settings(true))).status).toBe(200);
  expect(
    JSON.stringify(await rpc("tools/call", { name: "list_archive_sources", arguments: {} })),
  ).toContain("openList");
  expect(fetcher).not.toHaveBeenCalled();
  const result = await search();
  expect(JSON.stringify(result)).toContain("Жужжев Тест");
  expect(JSON.stringify(result)).not.toMatch(/<b>|example.org/u);
  expect(await search()).toEqual(result);
  expect(fetcher).toHaveBeenCalledTimes(1);
  const [url, options] = fetcher.mock.calls[0]!;
  expect(url.searchParams.get("search")).toBe("Жужжев");
  expect(options.redirect).toBe("error");
  expect(new Headers(options.headers).get("User-Agent")).toContain("radavod");
  const log = await keeper.json<{ log: { kind: string }[] }>("GET", "/api/members/log");
  expect(log.body.log.filter((e) => e.kind === "openList")).toHaveLength(1);
  expect(JSON.stringify(log.body)).not.toContain("Жужжев");
  expect((await keeper.call("POST", path, settings(false))).status).toBe(200);
  await search("Other");
  expect(fetcher).toHaveBeenCalledTimes(1);
  expect(JSON.stringify(await rpc("tools/list"))).toContain("search_people");
});

it("bounds responses and limits requests across searches", async () => {
  const fetcher = vi.fn(async () => new Response(" ".repeat(65537) + JSON.stringify(fixture)));
  vi.stubGlobal("fetch", fetcher);
  const { rpc, keeper } = await client();
  await keeper.call("POST", "/api/research/sharing", {
    body: { enabled: true, includeLiving: false, archives: true },
  });
  const search = (n: number) =>
    rpc("tools/call", {
      name: "search_archives",
      arguments: { sources: ["openList"], query: "Invented" + n },
    });
  expect(JSON.stringify(await search(0))).toContain("unavailable");
  for (let i = 1; i < 6; i++) await search(i);
  expect(JSON.stringify(await search(6))).toContain("rate-limited");
  expect(fetcher).toHaveBeenCalledTimes(6);
});

it("shares the source budget across tokens and deduplicates spelling results", async () => {
  const fetcher = vi.fn(async (_url: URL) => Response.json(fixture));
  vi.stubGlobal("fetch", fetcher);
  const { rpc, keeper, family } = await client();
  await keeper.call("POST", "/api/research/sharing", {
    body: { enabled: true, includeLiving: false, archives: true },
  });
  const query = (args: Record<string, unknown>) =>
    rpc("tools/call", {
      name: "search_archives",
      arguments: { query: "Жужжев", sources: ["openList"], ...args },
    });
  const result = await query({ variants: true, yearFrom: 1890, yearTo: 1890, place: "минск" });
  expect(JSON.stringify(result).match(/ru.openlist.wiki/gu)).toHaveLength(1);
  expect(fetcher.mock.calls.map(([url]) => url.searchParams.get("search"))).toEqual([
    "Жужжев",
    "Žužžiev",
    "Żużżiew",
  ]);
  expect(JSON.stringify(await query({ yearFrom: 1900 }))).not.toContain("Жужжев Тест");
  await runInDurableObject(family.env.ACCESS.getByName("family"), (_, { storage }) => {
    const store = sqliteAccess(storage.sql);
    for (let i = 0; i < 6; i++) store.tried("source", "openList", Date.now());
  });
  expect(JSON.stringify(await query({ page: 2 }))).toContain("rate-limited");
  expect(fetcher).toHaveBeenCalledTimes(4);
});

it("keeps Belarusian Open List requests, links and audit entries separate", async () => {
  const fetcher = vi.fn(async (_url: URL) =>
    Response.json([
      "Жужжэў",
      ["Жужжэў", "Other"],
      ["", ""],
      ["https://by.openlist.wiki/Test", "https://ru.openlist.wiki/Other"],
    ]),
  );
  vi.stubGlobal("fetch", fetcher);
  const { rpc, keeper } = await client();
  await keeper.call("POST", "/api/research/sharing", {
    body: { enabled: true, includeLiving: false, archives: true },
  });
  const result = await rpc("tools/call", {
    name: "search_archives",
    arguments: { sources: ["openListBy"], query: "Жужжэў" },
  });
  expect(fetcher.mock.calls.map(([url]) => url.origin)).toEqual(["https://by.openlist.wiki"]);
  expect(JSON.stringify(result)).toContain("by.openlist.wiki/Test");
  expect(JSON.stringify(result)).not.toContain("ru.openlist.wiki");
  const log = await keeper.json<{ log: { kind: string }[] }>("GET", "/api/members/log");
  expect(log.body.log.filter((e) => e.kind === "openListBy")).toHaveLength(1);
  expect(JSON.stringify(log.body)).not.toContain("Жужжэў");
});
