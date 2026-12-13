import { expect, it } from "vitest";
import { Family } from "./family";
import { client } from "./mcp-client";
it("requires a token even with a family cookie, checks origin, logs calls and disconnects", async () => {
  const off = new Family().browser();
  expect((await off.call("POST", "/mcp")).status).toBe(404);
  const { keeper, browser, request, rpc } = await client();
  const denied = await browser.call("POST", "/mcp");
  expect(denied.status).toBe(401);
  expect(denied.headers.get("www-authenticate")).toContain(
    "/.well-known/oauth-protected-resource/mcp",
  );
  expect((await request({}, "https://example.org")).status).toBe(403);
  expect(
    (
      await rpc("initialize", {
        protocolVersion: "2025-11-25",
        capabilities: {},
        clientInfo: { name: "test", version: "1" },
      })
    ).result,
  ).toMatchObject({ protocolVersion: "2025-11-25", capabilities: { tools: {}, prompts: {} } });
  expect((await request({ jsonrpc: "2.0", method: "notifications/initialized" })).status).toBe(202);
  expect((await rpc("tools/list")).result).toMatchObject({
    tools: expect.arrayContaining([expect.objectContaining({ name: "search_people" })]),
  });
  expect((await rpc("tools/call", { name: "search_people", arguments: {} })).result).toMatchObject({
    content: [{ type: "text", text: '{"people":[],"next":null}' }],
  });
  expect((await rpc("prompts/list")).result).toMatchObject({
    prompts: [{ name: "research_this_person" }],
  });
  const log = await keeper.json<{ log: { kind: string }[] }>("GET", "/api/members/log");
  expect(log.body.log.filter((e) => e.kind === "mcp")).toHaveLength(5);
  const connections = await browser.json<{ id: string }[]>("GET", "/api/research/connections");
  await browser.call("DELETE", "/api/research/connections/" + connections.body[0]!.id);
  expect((await request({})).status).toBe(401);
});

it("limits calls per token and refuses oversized messages", async () => {
  const { request } = await client();
  expect((await request("x".repeat(256 * 1024))).status).toBe(413);
  const ping = { jsonrpc: "2.0", id: 1, method: "ping" };
  for (let i = 0; i < 60; i++) expect((await request(ping)).status).toBe(200);
  expect((await request(ping)).status).toBe(429);
});
