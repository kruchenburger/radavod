import { afterEach, expect, it, vi } from "vitest";
import { client } from "./mcp-client";

afterEach(() => vi.unstubAllGlobals());

it("omits NARA without a key and isolates its header to the catalog", async () => {
  const fetcher = vi.fn(async (url: URL, _init: RequestInit) =>
    Response.json(
      url.hostname === "catalog.archives.gov"
        ? {
            body: {
              hits: {
                hits: [
                  {
                    _source: {
                      record: {
                        naId: 123456,
                        title: "Invented arrivals",
                        scopeAndContentNote: "<b>Fictional</b> person",
                        productionDates: [{ logicalDate: "1904" }],
                      },
                    },
                  },
                ],
              },
            },
          }
        : ["Test", [], [], []],
    ),
  );
  vi.stubGlobal("fetch", fetcher);
  const { rpc, keeper, family } = await client();
  await keeper.call("POST", "/api/research/sharing", {
    body: { enabled: true, includeLiving: false, archives: true },
  });
  const list = async () =>
    JSON.stringify(await rpc("tools/call", { name: "list_archive_sources", arguments: {} }));
  const search = async (sources: string[]) =>
    JSON.stringify(
      await rpc("tools/call", {
        name: "search_archives",
        arguments: { sources, query: "TestInvented", page: 2, yearFrom: 1900, yearTo: 1910 },
      }),
    );
  expect(await list()).not.toContain("nara");
  expect(JSON.stringify(await rpc("tools/list"))).not.toContain("nara");
  await search(["nara"]);
  expect(await list()).not.toContain("chroniclingAmerica");
  expect(JSON.stringify(await rpc("tools/list"))).not.toContain("chroniclingAmerica");
  await search(["chroniclingAmerica"]);
  expect(fetcher).not.toHaveBeenCalled();
  family.env.NARA_API_KEY = "invented-test-value";
  expect(await list()).toContain("nara");
  expect(await list()).not.toContain("chroniclingAmerica");
  const result = await search(["nara", "openList"]);
  expect(result).toContain("https://catalog.archives.gov/id/123456");
  expect(result).toContain("Fictional person");
  expect(result).toContain("not endorsed");
  expect(result).not.toContain("invented-test-value");
  const [url, options] = fetcher.mock.calls[0]!;
  expect(url.pathname).toBe("/api/v2/records/search");
  expect(url.searchParams.get("page")).toBe("2");
  expect(url.searchParams.get("startDate")).toBe("1900");
  expect(url.href).not.toContain("invented-test-value");
  expect(new Headers(options.headers).get("x-api-key")).toBe("invented-test-value");
  expect(new Headers(fetcher.mock.calls[1]![1].headers).has("x-api-key")).toBe(false);
  const log = JSON.stringify((await keeper.json("GET", "/api/members/log")).body);
  expect(log).toContain("nara");
  expect(log).not.toMatch(/TestInvented|invented-test-value/u);
});
