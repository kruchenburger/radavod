import { exports } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { app } from "../src/worker/app";
import type { Env } from "../src/worker/env";

const page = "<!doctype html>";
const asked: string[] = [];

function envWith(sample: unknown): Env {
  const fetch = (request: Request): Promise<Response> => {
    asked.push(new URL(request.url).pathname);
    return Promise.resolve(new Response(page, { headers: { "content-type": "text/html" } }));
  };
  return { ASSETS: { fetch }, SAMPLE: sample } as unknown as Env;
}

const on = envWith("on");
const screens = [
  "/sample",
  "/sample/tree/p1",
  "/sample/tree/p1?siblings=1",
  "/sample/branches",
  "/sample/branches?level=near&at=p1_0_0",
  "/sample/person/p1",
  "/sample/list/p1",
  "/sample/generations",
  "/sample/generations/p1",
];

it("is off unless an installation turns it on", async () => {
  const res = await exports.default.fetch("https://x/config");
  expect([res.status, await res.json()]).toEqual([200, { sample: false }]);
});

describe.each([
  ["on", true],
  ["off", false],
  ["ON", false],
  ["true", false],
  ["", false],
  [undefined, false],
])("SAMPLE is %j", (value, isOn) => {
  it(`says so in the config: ${isOn}`, async () => {
    const res = await app.request("/config", {}, envWith(value));
    expect(await res.json()).toEqual({ sample: isOn });
    // A change of the setting is seen at once.
    expect(res.headers.get("cache-control")).toBe("no-store");
  });

  it.each(screens)("answers %s as it should", async (path) => {
    const res = await app.request(path, {}, envWith(value));
    expect(res.status).toBe(isOn ? 200 : 404);
    expect((await res.text()) === page).toBe(isOn);
  });
});

it.each([
  ["on", 200, "/sample/tree.json"],
  ["on", 200, "/sample/places.json"],
  ["off", 404, "/sample/tree.json"],
  ["off", 404, "/sample/places.json"],
] as const)("SAMPLE %s gives %i for %s", async (value, status, path) => {
  asked.length = 0;
  const res = await app.request(path, {}, envWith(value));
  expect(res.status).toBe(status);
  expect(asked).toEqual(value === "on" ? [path] : []);
});

it("serves the page of the app, whatever the address", async () => {
  asked.length = 0;
  await app.request("/sample/person/p1", {}, on);
  expect(asked).toEqual(["/"]);
});

it.each([
  "/sample/",
  "/sample/tree",
  "/sample/tree/",
  "/sample/tree/p1/more",
  "/sample/branches/b1",
  "/sample/people",
  "/sample/tree/a b",
  "/samples",
  "/tree/p1",
])("knows no screen at %s", async (path) => {
  expect((await app.request(path, {}, on)).status).toBe(404);
});

it.each(["POST", "PUT", "DELETE"])("takes nothing by %s", async (method) => {
  expect((await app.request("/sample", { method }, on)).status).toBe(404);
});

it("is still closed to data", async () => {
  expect((await app.request("/api/tree", {}, on)).status).toBe(401);
});

it("serves only the protected shell for family links even when the example is off", async () => {
  const response = await app.request("/family/person/p1", {}, envWith("off"));
  expect(response.status).toBe(200);
  expect(response.headers.get("x-frame-options")).toBe("DENY");
  expect(await response.text()).toBe(page);
  expect((await app.request("/family/tree.json", {}, on)).status).toBe(404);
});

it.each([
  ["https://tiles.example/style.json", "https://tiles.example/style.json"],
  ["off", null],
  ["http://tiles.example/style.json", null],
  ["https://tiles.example/style.json?key=example", null],
  ["https://user@tiles.example/style.json", null],
])("offers only a public HTTPS map style or disables tiles (%s)", async (value, expected) => {
  const res = await app.request("/config", {}, { ...envWith("off"), MAP_STYLE: value });
  expect(await res.json()).toEqual({ sample: false, mapStyle: expected });
});

it("binds the early theme script and Mantine styles to a fresh nonce", async () => {
  const env = {
    ...on,
    ASSETS: {
      fetch: () =>
        new Response('<script id="theme"></script>', { headers: { "content-type": "text/html" } }),
    },
  } as unknown as Env;
  const seen = new Set<string>();
  for (const path of ["/sample", "/", "/sign-in"]) {
    const res = await app.request(path, {}, env);
    const nonce = (await res.text()).match(/nonce="([^"]+)"/)?.[1] ?? "";
    expect(nonce.length).toBeGreaterThan(20);
    expect(res.headers.get("content-security-policy")?.split("'nonce-" + nonce + "'")).toHaveLength(
      3,
    );
    expect(res.headers.get("cache-control")).toBe("no-store");
    seen.add(nonce);
  }
  expect(seen.size).toBe(3);
});
it.each([
  ["off", ""],
  ["https://maps.example/style.json", " https://maps.example"],
  ["https://*.example", ""],
])("limits map requests for %s", async (value, hosts) => {
  const response = await app.request("/sample", {}, { ...on, MAP_STYLE: value });
  const policy = response.headers.get("content-security-policy");
  expect(policy).toContain("connect-src 'self'" + hosts + ";");
  expect(policy).toContain("img-src 'self' data: blob:" + hosts + ";");
});

it("allows only exact HTTPS origins from the reviewed style", async () => {
  const response = await app.request(
    "/config",
    {},
    {
      ...on,
      MAP_STYLE: "https://maps.example/style",
      MAP_ORIGINS:
        "https://tiles.example https://*.example https://a.example/path http://bad.example",
    },
  );
  expect(response.headers.get("content-security-policy")).toContain(
    "connect-src 'self' https://maps.example https://tiles.example;",
  );
});
