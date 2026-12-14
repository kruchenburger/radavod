import { afterEach, expect, it, vi } from "vitest";
import { client } from "./mcp-client";

afterEach(() => vi.unstubAllGlobals());

const responses: Record<string, unknown> = {
  "api.openarchieven.nl": {
    response: {
      docs: [
        {
          personname: "Тест Жужжев",
          relationtype: "Child",
          eventtype: "Birth",
          eventdate: { year: 1890, month: 7, day: 9 },
          eventplace: ["Минск"],
          archive: "Example Archive",
          url: "https://www.openarchieven.nl/abc:123/en",
        },
      ],
    },
  },
  "archive.org": {
    response: {
      docs: [
        {
          identifier: "TestBook",
          title: ["Invented register"],
          date: "1891-01-01",
          description: ["<b>Test</b> book"],
          coverage: "Минск",
        },
      ],
    },
  },
  "www.loc.gov": {
    results: [
      {
        title: "Example Gazette",
        url: "https://www.loc.gov/resource/test/",
        description: ["Test news"],
        location_state: ["Example"],
        date: "1890-09-10",
      },
    ],
  },
};

it("queries selected archives with bounded pages and returns independent leads", async () => {
  const fetcher = vi.fn(async (url: URL, _options: RequestInit) =>
    Response.json(responses[url.hostname]),
  );
  vi.stubGlobal("fetch", fetcher);
  const { keeper, rpc, family } = await client();
  family.env.CHRONICLING_AMERICA = "on";
  await keeper.call("POST", "/api/research/sharing", {
    body: { enabled: true, includeLiving: false, archives: true },
  });
  const reply = await rpc("tools/call", {
    name: "search_archives",
    arguments: {
      sources: ["openArchives", "internetArchive", "chroniclingAmerica"],
      query: "Жужжев",
      place: "Минск",
      yearFrom: 1880,
      yearTo: 1900,
      page: 2,
    },
  });
  expect(fetcher).toHaveBeenCalledTimes(3);
  const [open, books, news] = fetcher.mock.calls.map(([url]) => url.searchParams);
  expect(open?.get("start")).toBe("5");
  expect(open?.get("name")).toBe("Жужжев 1880-1900");
  expect(open?.get("eventplace")).toBe("Минск");
  expect(books?.get("page")).toBe("2");
  expect(books?.get("q")).toContain("1880");
  expect(news?.get("sp")).toBe("2");
  expect(news?.get("dates")).toBe("1880/1900");
  for (const [, init] of fetcher.mock.calls)
    expect(new Headers(init.headers).has("x-api-key")).toBe(false);
  const result = JSON.stringify(reply);
  for (const expected of [
    "1890-07-09",
    "Example Archive",
    "https://archive.org/details/TestBook",
    "Test book",
    "Example Gazette",
    "Test news",
  ])
    expect(result).toContain(expected);
  expect(result).not.toContain("<b>");
  const log = await keeper.json<{ log: { kind: string }[] }>("GET", "/api/members/log");
  expect(log.body.log.map((e) => e.kind)).toEqual(
    expect.arrayContaining(["openArchives", "internetArchive", "chroniclingAmerica"]),
  );
});

it("keeps successful sources when another endpoint refuses access", async () => {
  vi.stubGlobal("fetch", async (url: URL) =>
    url.hostname === "archive.org"
      ? new Response("private response", { status: 429 })
      : Response.json(responses[url.hostname]),
  );
  const { keeper, rpc } = await client();
  await keeper.call("POST", "/api/research/sharing", {
    body: { enabled: true, includeLiving: false, archives: true },
  });
  const reply = JSON.stringify(
    await rpc("tools/call", {
      name: "search_archives",
      arguments: { sources: ["internetArchive", "openArchives"], query: "Жужжев" },
    }),
  );
  expect(reply).toContain("unavailable");
  expect(reply).not.toContain("private response");
  expect(reply).toContain("Тест Жужжев");
});

it("recognizes an empty Open Archives response and caps bursts", async () => {
  const fetcher = vi.fn(async () => Response.json({ response: { number_found: 0 } }));
  vi.stubGlobal("fetch", fetcher);
  const { rpc, keeper } = await client();
  await keeper.call("POST", "/api/research/sharing", {
    body: { enabled: true, includeLiving: false, archives: true },
  });
  const search = (page: number) =>
    rpc("tools/call", {
      name: "search_archives",
      arguments: { sources: ["openArchives"], query: "Жужжев", page },
    });
  for (let page = 1; page <= 4; page++)
    expect(JSON.stringify(await search(page))).not.toContain("unavailable");
  expect(JSON.stringify(await search(5))).toContain("rate-limited");
  expect(fetcher).toHaveBeenCalledTimes(4);
});
