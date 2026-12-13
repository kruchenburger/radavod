import { createHash, randomBytes } from "node:crypto";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import type { Page } from "@playwright/test";
import { expect, expectNoSideScroll } from "./page.ts";

/** The same invented table as the rest of the access walk. No external connector or archive. */
export async function connectResearch(keeper: Page, relative: Page) {
  const origin = new URL(keeper.url()).origin;
  await keeper.goto("/account");
  await keeper.getByRole("button", { name: "Allow connections" }).click();
  await expect(keeper.getByText(origin + "/mcp")).toBeVisible();

  const redirect_uri = "http://127.0.0.1:5182/callback";
  const registration = await relative.request.post("/oauth/register", {
    data: { redirect_uris: [redirect_uri], token_endpoint_auth_method: "none" },
  });
  expect(registration.status()).toBe(201);
  const { client_id } = (await registration.json()) as { client_id: string };
  const code_verifier = randomBytes(32).toString("base64url");
  const code_challenge = createHash("sha256").update(code_verifier).digest("base64url");
  const resource = origin + "/mcp";
  const state = randomBytes(16).toString("hex");
  const query = new URLSearchParams({
    response_type: "code",
    client_id,
    redirect_uri,
    resource,
    state,
    code_challenge,
    code_challenge_method: "S256",
  });
  await relative.route(redirect_uri + "?**", (route) =>
    route.fulfill({ contentType: "text/html", body: "<main></main>" }),
  );
  await relative.goto("/oauth/authorize?" + query);
  await relative.getByRole("button", { name: "Sign in with a passkey" }).click();
  await expect(relative.getByText(/Anthropic/)).toBeVisible();
  await expectNoSideScroll(relative);
  await relative.getByRole("button", { name: "Connect Claude" }).press("Enter");
  await relative.waitForURL(redirect_uri + "?**");
  const back = new URL(relative.url());
  expect(back.searchParams.get("state")).toBe(state);
  const code = back.searchParams.get("code") ?? "";
  const token = await relative.request.post("/oauth/token", {
    form: {
      grant_type: "authorization_code",
      code,
      client_id,
      code_verifier,
      redirect_uri,
      resource,
    },
  });
  expect(token.status()).toBe(200);
  const { access_token } = (await token.json()) as { access_token: string };
  const client = new Client({ name: "local-research", version: "1" });
  const endpoint = new URL(resource);
  endpoint.hostname = "127.0.0.1";
  const headers = { authorization: "Bearer " + access_token };
  await client.connect(new StreamableHTTPClientTransport(endpoint, { requestInit: { headers } }));
  try {
    expect((await client.listTools()).tools.map((t) => t.name)).toContain("record_finding");
    const result = await client.callTool({
      name: "search_people",
      arguments: { query: "Сымон Лазовік" },
    });
    expect(JSON.stringify(result.content)).toContain("Лазовік");
  } finally {
    await client.close();
  }
  await relative.goto("/account");
  await relative.getByRole("button", { name: "Disconnect", exact: true }).click();
  await expect(relative.getByText(redirect_uri)).toHaveCount(0);
  expect((await relative.request.post("/mcp", { headers, data: {} })).status()).toBe(401);
  await relative.goto("/family");
}
