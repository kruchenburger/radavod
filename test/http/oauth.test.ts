import { runInDurableObject } from "cloudflare:test";
import { expect, it } from "vitest";
import { Family, ORIGIN } from "./family";
import { newSecret } from "../../src/worker/secrets";
import { connect } from "./connector";
it("discovers only an enabled connector and refuses external callbacks", async () => {
  const keeper = new Family().browser();
  await keeper.setUp();
  const metadata = "/.well-known/oauth-authorization-server";
  expect((await keeper.call("GET", metadata)).status).toBe(404);
  await keeper.json("POST", "/api/research/sharing", {
    body: { enabled: true, includeLiving: false },
  });
  expect((await keeper.json("GET", metadata)).body).toMatchObject({
    issuer: ORIGIN,
    code_challenge_methods_supported: ["S256"],
  });
  expect(
    (await keeper.json("GET", "/.well-known/oauth-protected-resource/mcp")).body,
  ).toMatchObject({ resource: ORIGIN + "/mcp" });
  expect(
    (
      await keeper.call("POST", "/oauth/register", {
        body: { redirect_uris: ["https://example.org/callback"] },
      })
    ).status,
  ).toBe(400);
});

it("checks PKCE and resource, consumes the code once, rotates and revokes", async () => {
  const { token, exchange, browser, consent } = await connect("reader");
  expect(
    (
      await browser.call("POST", "/api/research/sharing", {
        body: { enabled: false, includeLiving: false },
      })
    ).status,
  ).toBe(403);
  expect(
    (await browser.call("POST", "/api/research/consent", { body: { ...consent, write: true } }))
      .status,
  ).toBe(403);
  expect((await token({ ...exchange, resource: ORIGIN + "/other" })).status).toBe(400);
  expect((await token({ ...exchange, code_verifier: newSecret() })).status).toBe(400);
  const first = await token(exchange);
  expect(first.status).toBe(200);
  expect((await token(exchange)).status).toBe(400);
  const refresh = {
    grant_type: "refresh_token",
    client_id: exchange.client_id,
    refresh_token: (await first.json<{ refresh_token: string }>()).refresh_token,
  };
  const second = await token(refresh);
  expect(second.status).toBe(200);

  const connections = await browser.json<{ id: string }[]>("GET", "/api/research/connections");
  expect(connections.body).toHaveLength(1);
  expect(
    (await browser.call("DELETE", "/api/research/connections/" + connections.body[0]!.id)).status,
  ).toBe(204);
  expect(
    (
      await token({
        ...refresh,
        refresh_token: (await second.json<{ refresh_token: string }>()).refresh_token,
      })
    ).status,
  ).toBe(400);
});

it("binds client IDs to approved return addresses and bounds token requests", async () => {
  const { browser, consent, token, exchange } = await connect();
  const registered = await browser.json<{ client_id: string }>("POST", "/oauth/register", {
    body: { redirect_uris: ["https://claude.ai/api/mcp/auth_callback"] },
  });
  expect(registered.status).toBe(201);
  const request = { ...consent.request, client_id: registered.body.client_id };
  expect(
    (await browser.call("GET", "/oauth/authorize?" + new URLSearchParams(request))).status,
  ).toBe(400);
  expect(
    (await browser.call("POST", "/api/research/consent", { body: { ...consent, request } })).status,
  ).toBe(400);
  expect(
    (await browser.call("POST", "/api/research/consent", { body: consent, origin: null })).status,
  ).toBe(403);
  const denied = await browser.json<{ redirect: string }>("POST", "/api/research/consent", {
    body: { ...consent, approve: false },
  });
  expect(new URL(denied.body.redirect).searchParams.get("error")).toBe("access_denied");
  expect((await token({ ...exchange, code: "a".repeat(256 * 1024) })).status).toBe(413);
  for (let i = 0; i < 29; i++) expect((await token({})).status).toBe(400);
  expect((await token(exchange)).status).toBe(429);
});

it("keeps only digests and revokes the whole grant on reuse of an earlier refresh token", async () => {
  const { family, browser, token, exchange } = await connect();
  const stub = family.env.ACCESS.getByName("family");
  const rows = () =>
    runInDurableObject(stub, (_, { storage }) =>
      JSON.stringify([
        ...storage.sql.exec("SELECT * FROM access_grant").toArray(),
        ...storage.sql.exec("SELECT * FROM access_spent_refresh").toArray(),
        ...storage.sql.exec("SELECT * FROM access_log").toArray(),
      ]),
    );
  expect(await rows()).not.toContain(exchange.code);
  type Tokens = { access_token: string; refresh_token: string };
  const initial = await (await token(exchange)).json<Tokens>();
  const refresh = (pair: Tokens) =>
    token({
      grant_type: "refresh_token",
      client_id: exchange.client_id,
      refresh_token: pair.refresh_token,
    });
  const rotated = await (await refresh(initial)).json<Tokens>();
  const current = await (await refresh(rotated)).json<Tokens>();
  const stored = await rows();
  for (const pair of [initial, rotated, current]) {
    expect(stored).not.toContain(pair.access_token);
    expect(stored).not.toContain(pair.refresh_token);
  }
  expect((await refresh(initial)).status).toBe(400);
  expect((await browser.json("GET", "/api/research/connections")).body).toEqual([]);
  expect((await refresh(current)).status).toBe(400);
});
