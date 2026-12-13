import { expect } from "vitest";
import { app } from "../../src/worker/app";
import { base64url, newSecret } from "../../src/worker/secrets";
import { Family, ORIGIN } from "./family";

export async function connect(role: "keeper" | "reader" | "editor" = "keeper") {
  const family = new Family();
  const keeper = family.browser();
  await keeper.setUp();
  const browser = role === "keeper" ? keeper : family.browser();
  if (role !== "keeper") await browser.join(await keeper.invite(role), "Bee");
  const settings = { enabled: true, includeLiving: false };
  expect((await keeper.json("POST", "/api/research/sharing", { body: settings })).status).toBe(200);
  const redirect_uri = "http://127.0.0.1:5182/callback";
  const registered = await browser.json<{ client_id: string }>("POST", "/oauth/register", {
    body: { redirect_uris: [redirect_uri], token_endpoint_auth_method: "none" },
  });
  expect(registered.status).toBe(201);
  const { client_id } = registered.body;
  const verifier = newSecret();
  const challenge = base64url(
    new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier))),
  );
  const request = {
    client_id,
    redirect_uri,
    code_challenge: challenge,
    code_challenge_method: "S256",
    response_type: "code",
    resource: ORIGIN + "/mcp",
    state: "state",
  };
  const page = await browser.call("GET", "/oauth/authorize?" + new URLSearchParams(request));
  expect(page.status).toBe(302);
  expect(page.headers.get("location")).toBe(
    "/connect#" +
      encodeURIComponent(
        JSON.stringify({
          response_type: "code",
          redirect_uri,
          client_id,
          code_challenge_method: "S256",
          code_challenge: challenge,
          state: "state",
          resource: ORIGIN + "/mcp",
        }),
      ),
  );
  const consent = { request, includeLiving: false, write: role !== "reader", approve: true };
  const approved = await browser.json<{ redirect: string }>("POST", "/api/research/consent", {
    body: consent,
  });
  expect(approved.status).toBe(200);
  const target = new URL(approved.body.redirect);
  expect(target.searchParams.get("state")).toBe("state");
  const code = target.searchParams.get("code")!;
  const exchange = {
    grant_type: "authorization_code",
    code,
    client_id,
    redirect_uri,
    code_verifier: verifier,
    resource: request.resource,
  };
  const token = (input: Record<string, string>) =>
    app.request(
      ORIGIN + "/oauth/token",
      { method: "POST", body: new URLSearchParams(input) },
      family.env,
    );
  return { family, keeper, browser, consent, exchange, token };
}
